from __future__ import annotations

import os
import re
import base64
import hashlib
import hmac
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile, Form
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from PIL import Image, ImageFilter, ImageOps
import pytesseract
try:
    import psutil
except Exception:  # noqa: BLE001
    psutil = None
import psycopg

try:
    from rag import ingest_document_for_rag, router as rag_router
    RAG_IMPORT_ERROR: Exception | None = None
except Exception as exc:  # noqa: BLE001
    # Keep core OCR/queue endpoints available even if optional RAG stack fails.
    rag_router = None
    RAG_IMPORT_ERROR = exc

    def ingest_document_for_rag(*args, **kwargs):  # type: ignore[no-redef]
        raise RuntimeError(f"RAG module unavailable: {RAG_IMPORT_ERROR}")


BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

DB_CONFIG = {
    "dbname": os.getenv("DB_NAME", "aisquared_db"),
    "user": os.getenv("DB_USER", "postgres"),
    "password": os.getenv("DB_PASSWORD", "1234"),
    "host": os.getenv("DB_HOST", "localhost"),
    "port": int(os.getenv("DB_PORT", "5432")),
}

# Point pytesseract to the installed binary on Windows.
pytesseract.pytesseract.tesseract_cmd = r"C:\\Program Files\\Tesseract-OCR\\tesseract.exe"

app = FastAPI(title="AI Squared OCR API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

if rag_router is not None:
    app.include_router(rag_router, prefix="/api/rag", tags=["RAG"])
elif RAG_IMPORT_ERROR is not None:
    print(f"[startup warning] RAG router disabled: {RAG_IMPORT_ERROR}")

@app.get("/system/load")
def system_load() -> JSONResponse:
    if psutil is None:
        raise HTTPException(status_code=500, detail="psutil not installed")
    cpu = psutil.cpu_percent(interval=0.1)
    mem = psutil.virtual_memory().percent
    return JSONResponse({"cpu": cpu, "ram": mem})


def get_conn():
    return psycopg.connect(**DB_CONFIG)


def _normalize_email(value: str) -> str:
    return value.strip().lower()


def _normalize_role(value: str | None) -> str:
    role = (value or "").strip().lower()
    if role == "admin":
        return "admin"
    return "employee"


_JOB_TITLES = {
    "Chief Executive Officer",
    "Vice President",
    "Operation Officer",
    "Logistic Officer",
    "Accounting Supervisor",
    "Accounting Staff",
    "IT Head",
    "IT Senior",
    "IT Junior",
    "Purchasing Officer",
    "Operation Staff",
    "Logistic Staff",
    "Security Staff",
    "Utility Personnel",
    "Caretaker",
}
_JOB_TITLE_LOOKUP = {title.lower(): title for title in _JOB_TITLES}


def _normalize_job_title(value: str | None) -> str:
    raw = (value or "").strip()
    if not raw:
        return "Operation Staff"
    normalized = _JOB_TITLE_LOOKUP.get(raw.lower())
    if normalized:
        return normalized
    return "Operation Staff"


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"pbkdf2_sha256${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, salt_b64, digest_b64 = stored_hash.split("$", 2)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.b64decode(salt_b64.encode())
        expected = base64.b64decode(digest_b64.encode())
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _get_user_by_email(email: str) -> dict[str, Any] | None:
    normalized = _normalize_email(email)
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, full_name, email, password_hash, role, job_title, job_titles, profile_image_data, created_at, updated_at
                FROM users
                WHERE LOWER(email) = %s
                LIMIT 1
                """,
                (normalized,),
            )
            return cur.fetchone()


def _coerce_job_titles(payload: dict[str, Any], fallback: str) -> list[str]:
    raw = payload.get("job_titles")
    if raw is None:
        raw = payload.get("jobTitles")
    if raw is None:
        raw = payload.get("roles")

    titles: list[str] = []
    if isinstance(raw, list):
        titles = [str(item) for item in raw if str(item or "").strip()]
    elif isinstance(raw, str):
        cleaned = raw.strip()
        if cleaned:
            titles = [chunk.strip() for chunk in cleaned.split(",") if chunk.strip()]

    if not titles:
        titles = [fallback]
    # Preserve order but de-dupe (case-insensitive)
    seen: set[str] = set()
    normalized: list[str] = []
    for title in titles:
        key = title.strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        normalized.append(title)
    return normalized


def _serialize_user(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["full_name"],
        "email": row["email"],
        "role": row["role"],
        "job_title": row.get("job_title") or "",
        "job_titles": row.get("job_titles") or ([row.get("job_title")] if row.get("job_title") else []),
        "profile_image_data": row.get("profile_image_data") or None,
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _list_user_accounts() -> list[dict[str, Any]]:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, full_name, email, role, job_title, job_titles, profile_image_data, created_at, updated_at
                FROM users
                ORDER BY LOWER(full_name) ASC, LOWER(email) ASC
                """
            )
            return cur.fetchall()


def _create_user_account(
    name: str,
    email: str,
    password: str,
    role: str,
    job_title: str,
    job_titles: list[str] | None = None,
) -> dict[str, Any]:
    normalized_email = _normalize_email(email)
    normalized_role = _normalize_role(role)
    normalized_job_title = _normalize_job_title(job_title)
    normalized_job_titles = [
        _normalize_job_title(title)
        for title in (job_titles or [normalized_job_title])
        if str(title or "").strip()
    ]
    if not normalized_job_titles:
        normalized_job_titles = [normalized_job_title]
    password_hash = _hash_password(password)
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                INSERT INTO users (full_name, email, password_hash, role, job_title, job_titles)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id, full_name, email, role, job_title, job_titles, profile_image_data, created_at, updated_at
                """,
                (
                    name.strip(),
                    normalized_email,
                    password_hash,
                    normalized_role,
                    normalized_job_title,
                    normalized_job_titles,
                ),
            )
            row = cur.fetchone()
        conn.commit()
    return row


def _update_user_profile_image(email: str, profile_image_data: str | None) -> dict[str, Any] | None:
    normalized_email = _normalize_email(email)
    normalized_image = (profile_image_data or "").strip() or None
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                UPDATE users
                SET profile_image_data = %s, updated_at = NOW()
                WHERE LOWER(email) = %s
                RETURNING id, full_name, email, role, job_title, job_titles, profile_image_data, created_at, updated_at
                """,
                (normalized_image, normalized_email),
            )
            row = cur.fetchone()
        conn.commit()
    return row


def _index_document_in_rag(
    doc_id: int,
    filename: str,
    ocr_text: str | None,
    fields: list[dict[str, Any]] | None,
    folder: str | None = None,
    created_at: datetime | str | None = None,
) -> None:
    try:
        ingest_document_for_rag(
            doc_id=doc_id,
            filename=filename,
            ocr_text=ocr_text,
            fields=fields,
            folder=folder,
            created_at=created_at,
        )
    except Exception as exc:  # noqa: BLE001
        # Keep OCR/extraction endpoints responsive even if indexing fails.
        print(f"[RAG index warning] doc_id={doc_id}: {exc}")


def init_db() -> None:
    schema_path = BASE_DIR / "schema.sql"
    if not schema_path.exists():
        return
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(schema_path.read_text())
        conn.commit()


def preprocess_image(image: Image.Image) -> Image.Image:
    image = ImageOps.exif_transpose(image)
    gray = image.convert("L")
    width, height = gray.size
    gray = gray.resize((int(width * 2), int(height * 2)))
    gray = ImageOps.autocontrast(gray)
    gray = gray.filter(ImageFilter.MedianFilter(size=3))
    threshold = 165
    bw = gray.point(lambda x: 255 if x > threshold else 0, mode="1")
    return bw.convert("L")


def _ocr_score(text: str) -> int:
    base = sum(ch.isalnum() for ch in text)
    upper = text.upper()
    bonus = 0
    for token, weight in [
        ("PAYMENT", 60),
        ("VOUCHER", 60),
        ("PV", 20),
        ("TOTAL", 20),
        ("AMOUNT", 20),
        ("DATE", 10),
    ]:
        if token in upper:
            bonus += weight
    if re.search(r"\b\d{1,2}\s+[A-Z]+\s+\d{4}\b", upper):
        bonus += 20
    if re.search(r"\b[A-Z]+\s+\d{1,2},\s*\d{4}\b", upper):
        bonus += 20
    if re.search(r"\b\d{1,3}(?:[,\s]\d{3})+(?:\.\d{2})\b", upper):
        bonus += 20
    return base + bonus


def run_ocr(file_path: Path) -> str:
    try:
        image = Image.open(file_path)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Unable to read image: {exc}")
    try:
        best_text = ""
        best_score = -1
        collected: list[str] = []
        for angle in (0, 90, 180, 270):
            rotated = image.rotate(angle, expand=True) if angle else image
            processed = preprocess_image(rotated)
            gray_variant = ImageOps.autocontrast(rotated.convert("L")).filter(
                ImageFilter.MedianFilter(size=1)
            )
            for variant in (processed, gray_variant):
                for psm in (6, 4, 11):
                    text = pytesseract.image_to_string(
                        variant, config=f"--oem 3 --psm {psm}"
                    )
                    if text.strip():
                        collected.append(text)
                    score = _ocr_score(text)
                    if score > best_score:
                        best_score = score
                        best_text = text
        deduped = []
        seen = set()
        for text in [best_text, *collected]:
            normalized = text.strip()
            if not normalized or normalized in seen:
                continue
            seen.add(normalized)
            deduped.append(normalized)
        return "\n\n".join(deduped)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"OCR failed: {exc}")


def infer_folder_from_text(text: str, filename: str, doc_type: str | None = None) -> str:
    if doc_type == "Payment Voucher":
        return "Payment Voucher"
    if doc_type == "Disbursement Voucher":
        return "Disbursement Voucher"
    combined = f"{text} {filename}".lower()
    if "payment voucher" in combined:
        return "Payment Voucher"
    if "disbursement voucher" in combined or "disbursement" in combined:
        return "Disbursement Voucher"
    if "manual" in combined:
        return "Payment Voucher"
    if "voucher" in combined:
        return "Disbursement Voucher"
    return "Other Documents"


def save_document(
    filename: str,
    content_type: str | None,
    size: int,
    file_bytes: bytes,
    ocr_text: str,
) -> dict[str, Any]:
    extracted_fields = extract_fields_from_text(ocr_text)
    doc_type = next(
        (f["extracted_value"] for f in extracted_fields if f["field_name"] == "Document Type"),
        "",
    )
    folder = infer_folder_from_text(f"{doc_type} {ocr_text}", filename, doc_type)
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                INSERT INTO document_uploads
                (filename, content_type, size, folder, file_bytes, ocr_text)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING id, filename, size, folder, created_at
                """,
                (filename, content_type, size, folder, file_bytes, ocr_text),
            )
            row = cur.fetchone()
        conn.commit()
    upsert_extracted_fields(row["id"], extracted_fields)
    upsert_mismatch_check(row["id"], filename, extracted_fields)
    upsert_missing_field_alert(row["id"], extracted_fields)
    _index_document_in_rag(
        doc_id=row["id"],
        filename=row["filename"],
        ocr_text=ocr_text,
        fields=extracted_fields,
        folder=row.get("folder"),
        created_at=row.get("created_at"),
    )
    return row


def list_uploads(folder: str | None, search: str | None) -> list[dict[str, Any]]:
    query = """
        SELECT id, filename, size, folder, created_at
        FROM document_uploads
        WHERE (%s::text IS NULL OR folder = %s::text)
          AND (%s::text IS NULL OR filename ILIKE %s::text)
        ORDER BY created_at DESC
    """
    search_term = f"%{search}%" if search else None
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(query, (folder, folder, search_term, search_term))
            rows = cur.fetchall()
    return rows


def search_documents(query: str | None, limit: int = 12) -> list[dict[str, Any]]:
    trimmed_query = (query or "").strip()
    search_term = f"%{trimmed_query}%" if trimmed_query else None
    bounded_limit = max(1, min(limit, 50))
    sql = """
        SELECT
            d.id,
            d.filename,
            d.folder,
            d.created_at,
            MAX(
                CASE
                    WHEN ef.field_name = 'Document Type'
                    THEN COALESCE(NULLIF(ef.corrected_value, ''), ef.extracted_value)
                END
            ) AS document_type,
            MAX(
                CASE
                    WHEN ef.field_name = 'Vendor'
                    THEN COALESCE(NULLIF(ef.corrected_value, ''), ef.extracted_value)
                END
            ) AS vendor,
            MAX(
                CASE
                    WHEN ef.field_name = 'Document Date'
                    THEN COALESCE(NULLIF(ef.corrected_value, ''), ef.extracted_value)
                END
            ) AS document_date,
            MAX(
                CASE
                    WHEN ef.field_name = 'Amount'
                    THEN COALESCE(NULLIF(ef.corrected_value, ''), ef.extracted_value)
                END
            ) AS amount,
            MAX(
                CASE
                    WHEN ef.field_name = 'Reference'
                    THEN COALESCE(NULLIF(ef.corrected_value, ''), ef.extracted_value)
                END
            ) AS reference
        FROM document_uploads d
        LEFT JOIN extracted_fields ef
          ON ef.document_id = d.id
        WHERE (
            %s::text IS NULL
            OR d.filename ILIKE %s::text
            OR COALESCE(d.folder, '') ILIKE %s::text
            OR EXISTS (
                SELECT 1
                FROM extracted_fields ef_search
                WHERE ef_search.document_id = d.id
                  AND COALESCE(
                    NULLIF(ef_search.corrected_value, ''),
                    ef_search.extracted_value,
                    ''
                  ) ILIKE %s::text
            )
        )
        GROUP BY d.id, d.filename, d.folder, d.created_at
        ORDER BY d.created_at DESC
        LIMIT %s
    """
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                sql,
                (search_term, search_term, search_term, search_term, bounded_limit),
            )
            rows = cur.fetchall()
    return rows


def _get_chat_thread_by_id(thread_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, title, created_at, updated_at
                FROM chat_threads
                WHERE id = %s
                """,
                (thread_id,),
            )
            thread = cur.fetchone()
            if not thread:
                return None

            cur.execute(
                """
                SELECT order_index, role, title, text, meta
                FROM chat_thread_messages
                WHERE thread_id = %s
                ORDER BY order_index ASC
                """,
                (thread_id,),
            )
            messages = cur.fetchall()

            cur.execute(
                """
                SELECT order_index, file_name
                FROM chat_thread_sources
                WHERE thread_id = %s
                ORDER BY order_index ASC
                """,
                (thread_id,),
            )
            sources = cur.fetchall()

    return {
        "id": thread["id"],
        "title": thread["title"],
        "created_at": thread["created_at"],
        "updated_at": thread["updated_at"],
        "messages": messages,
        "uploaded_files": [item["file_name"] for item in sources],
    }


def list_chat_threads(limit: int = 20) -> list[dict[str, Any]]:
    bounded_limit = max(1, min(limit, 100))
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id
                FROM chat_threads
                ORDER BY updated_at DESC, created_at DESC
                LIMIT %s
                """,
                (bounded_limit,),
            )
            ids = [row["id"] for row in cur.fetchall()]

    threads: list[dict[str, Any]] = []
    for thread_id in ids:
        thread = _get_chat_thread_by_id(thread_id)
        if thread:
            threads.append(thread)
    return threads


def upsert_chat_thread(payload: dict[str, Any]) -> dict[str, Any]:
    title = str(payload.get("title") or "Untitled thread").strip() or "Untitled thread"
    incoming_messages = payload.get("messages") or []
    incoming_files = payload.get("uploaded_files") or []
    thread_id = payload.get("id")

    normalized_messages: list[dict[str, Any]] = []
    for item in incoming_messages:
        if not isinstance(item, dict):
            continue
        text = str(item.get("text") or "").strip()
        role = str(item.get("role") or "assistant").strip().lower()
        if not text:
            continue
        if role not in {"assistant", "user"}:
            role = "assistant"
        normalized_messages.append(
            {
                "role": role,
                "title": str(item.get("title") or "").strip() or None,
                "text": text,
                "meta": str(item.get("meta") or "").strip() or None,
            }
        )

    normalized_files = [
        str(file_name).strip()
        for file_name in incoming_files
        if str(file_name).strip()
    ]

    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            resolved_id: int | None = None
            if isinstance(thread_id, int):
                cur.execute("SELECT id FROM chat_threads WHERE id = %s", (thread_id,))
                existing = cur.fetchone()
                if existing:
                    resolved_id = existing["id"]

            if resolved_id is None:
                cur.execute(
                    """
                    INSERT INTO chat_threads (title, created_at, updated_at)
                    VALUES (%s, NOW(), NOW())
                    RETURNING id
                    """,
                    (title,),
                )
                resolved_id = cur.fetchone()["id"]
            else:
                cur.execute(
                    """
                    UPDATE chat_threads
                    SET title = %s, updated_at = NOW()
                    WHERE id = %s
                    """,
                    (title, resolved_id),
                )
                cur.execute("DELETE FROM chat_thread_messages WHERE thread_id = %s", (resolved_id,))
                cur.execute("DELETE FROM chat_thread_sources WHERE thread_id = %s", (resolved_id,))

            for index, message in enumerate(normalized_messages):
                cur.execute(
                    """
                    INSERT INTO chat_thread_messages
                    (thread_id, order_index, role, title, text, meta)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        resolved_id,
                        index,
                        message["role"],
                        message["title"],
                        message["text"],
                        message["meta"],
                    ),
                )

            for index, file_name in enumerate(normalized_files):
                cur.execute(
                    """
                    INSERT INTO chat_thread_sources
                    (thread_id, order_index, file_name)
                    VALUES (%s, %s, %s)
                    """,
                    (resolved_id, index, file_name),
                )

        conn.commit()

    thread = _get_chat_thread_by_id(int(resolved_id))
    if not thread:
        raise HTTPException(status_code=500, detail="Unable to persist chat thread.")
    return thread


def get_prompt_policies() -> list[dict[str, Any]]:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, policy_key, label, enabled, config_json, updated_at
                FROM prompt_policies
                ORDER BY id ASC
                """
            )
            return cur.fetchall()


def toggle_prompt_policy(policy_key: str, enabled: bool) -> dict[str, Any] | None:
    normalized_key = policy_key.strip()
    if not normalized_key:
        raise HTTPException(status_code=400, detail="Missing policy key.")
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                UPDATE prompt_policies
                SET enabled = %s, updated_at = NOW()
                WHERE policy_key = %s
                RETURNING id, policy_key, label, enabled, config_json, updated_at
                """,
                (enabled, normalized_key),
            )
            row = cur.fetchone()
        conn.commit()
    return row


def get_ocr_by_id(doc_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, filename, ocr_text, folder, created_at
                FROM document_uploads
                WHERE id = %s
                """,
                (doc_id,),
            )
            return cur.fetchone()


def get_file_by_id(doc_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, filename, content_type, file_bytes
                FROM document_uploads
                WHERE id = %s
                """,
                (doc_id,),
            )
            return cur.fetchone()


def extract_fields_from_text(text: str) -> list[dict[str, Any]]:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    upper_lines = [line.upper() for line in lines]
    upper_text = " ".join(upper_lines)

    has_disbursement = any("DISBURSEMENT VOUCHER" in line for line in upper_lines)
    has_payment_voucher = any("PAYMENT VOUCHER" in line for line in upper_lines) or (
        any("PAYMENT" in line for line in upper_lines)
        and any("VOUCHER" in line for line in upper_lines)
    )
    if not has_disbursement:
        has_disbursement = any("APV" in line for line in upper_lines) or any(
            "CV NUMBER" in line for line in upper_lines
        )
    doc_type = (
        "Disbursement Voucher"
        if has_disbursement
        else "Payment Voucher"
        if has_payment_voucher
        else "Voucher"
        if any("VOUCHER" in line for line in upper_lines)
        else "Invoice"
        if any("INVOICE" in line for line in upper_lines)
        else "Purchase Order"
        if any("PURCHASE ORDER" in line for line in upper_lines)
        else "Unclassified"
    )

    reference = None
    if doc_type == "Disbursement Voucher" or any("CV NUMBER" in line for line in upper_lines):
        cv_regex = re.compile(r"CV\s*NUMBER\s*[:#]?\s*([0-9O-]{3,})", re.IGNORECASE)
        for line in lines:
            if "CV" in line.upper() and "NUMBER" in line.upper():
                match = cv_regex.search(line)
                if match:
                    number = match.group(1).replace("O", "0").replace("o", "0")
                    reference = f"CV Number {number}"
                    break
        if not reference:
            match = cv_regex.search(text)
            if match:
                number = match.group(1).replace("O", "0").replace("o", "0")
                reference = f"CV Number {number}"
    else:
        pv_regex = re.compile(r"P\s*V\s*NO\.?\s*[:#]?\s*([0-9O]{2,})", re.IGNORECASE)
        for line in lines:
            if "PV" in line.upper() and "NO" in line.upper():
                match = pv_regex.search(line)
                if match:
                    number = match.group(1).replace("O", "0").replace("o", "0")
                    reference = f"PV No. {number}"
                    break
        if not reference:
            match = pv_regex.search(text)
            if match:
                number = match.group(1).replace("O", "0").replace("o", "0")
                reference = f"PV No. {number}"
    if not reference:
        token_match = re.search(r"\b(INV|PV|PO|VCH)[-\s]?[0-9]+\b", text, re.IGNORECASE)
        reference = token_match.group(0) if token_match else None

    date_match = None
    month_map = {
        "JAN": "JANUARY",
        "FEB": "FEBRUARY",
        "MAR": "MARCH",
        "APR": "APRIL",
        "MAY": "MAY",
        "JUN": "JUNE",
        "JUL": "JULY",
        "AUG": "AUGUST",
        "SEP": "SEPTEMBER",
        "OCT": "OCTOBER",
        "NOV": "NOVEMBER",
        "DEC": "DECEMBER",
    }
    month_abbr = "|".join(month_map.keys())
    month_regex = re.compile(
        rf"\b({month_abbr})[A-Z]*\s+\d{{1,2}},?\s+\d{{4}}\b", re.IGNORECASE
    )
    # Prefer lines that include DATE
    date_line = next((line for line in upper_lines if "DATE" in line), "")
    candidates = [date_line] if date_line else []
    if date_line:
        date_index = upper_lines.index(date_line)
        if date_index + 1 < len(upper_lines):
            candidates.append(upper_lines[date_index + 1])
    candidates.append(upper_text)
    for candidate in candidates:
        match = month_regex.search(candidate)
        if match:
            token = match.group(0).upper()
            parts = token.split()
            if parts:
                abbr = parts[0][:3]
                month_full = month_map.get(abbr, parts[0])
                date_match = " ".join([month_full, *parts[1:]])
                break
    if not date_match:
        date_patterns = [
            r"\b\d{4}[-/]\d{2}[-/]\d{2}\b",
            r"\b\d{1,2}\s+[A-Za-z]+\s+\d{4}\b",
            r"\b[A-Za-z]+\s+\d{1,2},\s*\d{4}\b",
        ]
        for pattern in date_patterns:
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                date_match = match.group(0)
                break

    amount_candidates: list[tuple[float, str]] = []
    amount_pattern = re.compile(
        r"(PHP|Php|php|₱|P)?\s?\d{1,3}(?:[,\s]\d{3})*(?:\.\d{2})?"
    )
    php_pattern = re.compile(r"(PHP|Php|php|₱)\s*([0-9O][0-9O,.\s]{4,})")
    big_number_pattern = re.compile(r"\d{1,3}(?:[,\s]\d{3})+(?:\.\d{2})?")
    long_number_pattern = re.compile(r"\d{4,}(?:\.\d{2})?")
    amount_hint_tokens = ("TOTAL", "AMOUNT", "THE SUM OF", "CHEQUE AMOUNT", "PHP", "₱")
    reference_tokens = ("CV NUMBER", "CV NO", "PV NO", "REFERENCE", "REF NO", "APV", "CHECK NO")

    def line_looks_like_reference(candidate_line: str) -> bool:
        upper_line = candidate_line.upper()
        return any(token in upper_line for token in reference_tokens)

    def line_is_reference_adjacent(index: int, candidate_line: str) -> bool:
        stripped = candidate_line.strip()
        if not stripped or not re.fullmatch(r"[0-9O.,\-_ ]+", stripped, re.IGNORECASE):
            return False

        neighbors = []
        if index > 0:
            neighbors.append(lines[index - 1])
        if index + 1 < len(lines):
            neighbors.append(lines[index + 1])

        return any(line_looks_like_reference(neighbor) for neighbor in neighbors)

    def line_supports_amount(candidate_line: str) -> bool:
        upper_line = candidate_line.upper()
        return any(token in upper_line for token in amount_hint_tokens)

    def clean_amount_token(raw_value: str) -> tuple[float, str] | None:
        cleaned = (
            raw_value.replace("₱", "")
            .replace("PHP", "")
            .replace("Php", "")
            .replace("php", "")
            .replace("P", "")
            .replace(",", "")
            .replace(" ", "")
            .strip()
        )
        cleaned = re.sub(r"(?<=\d)O(?=\d)", "0", cleaned)
        if cleaned.count(".") > 1:
            last_dot = cleaned.rfind(".")
            cleaned = cleaned[:last_dot].replace(".", "") + cleaned[last_dot:]
        if not cleaned.replace(".", "").isdigit():
            return None
        try:
            value = float(cleaned)
        except ValueError:
            return None
        if value < 1000:
            return None
        return value, cleaned

    def extract_amounts_from_line(candidate_line: str) -> list[tuple[float, str]]:
        parsed: list[tuple[float, str]] = []
        for match in amount_pattern.finditer(candidate_line):
            token = clean_amount_token(match.group(0))
            if token:
                parsed.append(token)
        return parsed

    def disbursement_priority_amount() -> str | None:
        priority_labels = (
            ("CHEQUE AMOUNT", 5, 140),
            ("AMOUNT", 3, 90),
            ("TOTAL", 3, 100),
            ("THE SUM OF", 2, 80),
        )
        scored: list[tuple[int, float, str]] = []
        for index, line in enumerate(lines):
            upper_line = line.upper()
            for label, look_ahead, score in priority_labels:
                if label not in upper_line:
                    continue
                window = [line]
                for offset in range(1, look_ahead + 1):
                    if index + offset < len(lines):
                        next_line = lines[index + offset]
                        if not line_looks_like_reference(next_line) and not line_is_reference_adjacent(
                            index + offset, next_line
                        ):
                            window.append(next_line)
                for candidate_line in window:
                    for value, cleaned in extract_amounts_from_line(candidate_line):
                        bonus = 10 if "." in cleaned else 0
                        scored.append((score + bonus, value, cleaned))
        if scored:
            best = max(scored, key=lambda item: (item[0], item[1]))
            return best[2]
        return None

    amount = None
    if doc_type == "Disbursement Voucher":
        amount = disbursement_priority_amount()

    for index, line in enumerate(lines):
        if (
            line_looks_like_reference(line) or line_is_reference_adjacent(index, line)
        ) and not line_supports_amount(line):
            continue
        amount_candidates.extend(extract_amounts_from_line(line))

    php_hits = php_pattern.findall(text)
    if php_hits:
        parsed: list[tuple[float, str]] = []
        for _, raw in php_hits:
            token = clean_amount_token(raw)
            if token:
                parsed.append(token)
        if parsed and not amount:
            amount = max(parsed, key=lambda item: (item[0], len(item[1])))[1]
    for index, line in enumerate(lines):
        if line_supports_amount(line):
            parsed = extract_amounts_from_line(line)
            if parsed and not amount:
                amount = max(parsed, key=lambda item: (item[0], len(item[1])))[1]
                break
    # Global fallback: scan entire text for large numbers
    all_matches = []
    for index, line in enumerate(lines):
        if (
            line_looks_like_reference(line) or line_is_reference_adjacent(index, line)
        ) and not line_supports_amount(line):
            continue
        for match in big_number_pattern.finditer(line):
            all_matches.append(match.group(0))
        for match in long_number_pattern.finditer(line):
            all_matches.append(match.group(0))
    for raw in all_matches:
        token = clean_amount_token(raw)
        if token:
            amount_candidates.append(token)
    if not amount and amount_candidates:
        big = [item for item in amount_candidates if item[0] >= 100000]
        pool = big if big else amount_candidates
        amount = max(pool, key=lambda item: (item[0], len(item[1])))[1]

    vendor = ""
    vendor_pattern = re.compile(
        r"[A-Z0-9&.,'\- ]+(CORP|CORPORATION|INC|LTD|LLC|COMPANY)", re.IGNORECASE
    )
    for line in lines:
        match = vendor_pattern.search(line)
        if match:
            vendor = match.group(0).strip()
            break
    if not vendor:
        vendor = lines[0] if lines else ""

    return [
        {"field_name": "Document Type", "extracted_value": doc_type, "confidence": 0.92},
        {"field_name": "Vendor", "extracted_value": vendor or "Unknown", "confidence": 0.84},
        {"field_name": "Document Date", "extracted_value": date_match or "Not found", "confidence": 0.76},
        {"field_name": "Amount", "extracted_value": amount or "Not found", "confidence": 0.8},
        {"field_name": "Reference", "extracted_value": reference or "Not found", "confidence": 0.78},
    ]


def upsert_extracted_fields(doc_id: int, fields: list[dict[str, Any]]) -> None:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM extracted_fields WHERE document_id = %s", (doc_id,))
            for field in fields:
                cur.execute(
                    """
                    INSERT INTO extracted_fields
                    (document_id, field_name, extracted_value, corrected_value, confidence)
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    (
                        doc_id,
                        field.get("field_name"),
                        field.get("extracted_value"),
                        field.get("corrected_value"),
                        field.get("confidence"),
                    ),
                )
        conn.commit()


def get_fields(doc_id: int) -> list[dict[str, Any]]:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, field_name, extracted_value, corrected_value, confidence
                FROM extracted_fields
                WHERE document_id = %s
                ORDER BY id
                """,
                (doc_id,),
            )
            return cur.fetchall()


def update_corrections(doc_id: int, updates: list[dict[str, Any]]) -> None:
    with get_conn() as conn:
        with conn.cursor() as cur:
            for item in updates:
                cur.execute(
                    """
                    UPDATE extracted_fields
                    SET corrected_value = %s
                    WHERE document_id = %s AND field_name = %s
                    """,
                    (item.get("corrected_value"), doc_id, item.get("field_name")),
                )
        conn.commit()


def _coalesced_field_map(fields: list[dict[str, Any]]) -> dict[str, str]:
    by_name: dict[str, str] = {}
    for field in fields:
        corrected = (field.get("corrected_value") or "").strip()
        extracted = (field.get("extracted_value") or "").strip()
        by_name[field.get("field_name", "")] = corrected or extracted
    return by_name


def _parse_amount(value: str | None) -> float | None:
    if not value:
        return None
    cleaned = (
        value.replace("₱", "")
        .replace("PHP", "")
        .replace("Php", "")
        .replace("php", "")
        .replace(",", "")
        .replace(" ", "")
        .strip()
    )
    cleaned = re.sub(r"(?<=\d)O(?=\d)", "0", cleaned)
    try:
        return float(cleaned) if cleaned.replace(".", "").isdigit() else None
    except ValueError:
        return None


def _digits_only(value: str | None) -> str:
    return re.sub(r"\D", "", value or "")


def _safe_mismatch_amount_text(fields: dict[str, str], ocr_text: str | None) -> str:
    amount_text = (fields.get("Amount") or "Not found").strip()
    reference = (fields.get("Reference") or "").strip()
    document_type = (fields.get("Document Type") or "").strip()

    amount_digits = _digits_only(amount_text)
    reference_digits = _digits_only(reference)
    suspicious_reference_amount = (
        "Voucher" in document_type
        and amount_digits
        and reference_digits
        and amount_digits == reference_digits
    )
    if not suspicious_reference_amount:
        return amount_text

    refreshed_fields = _coalesced_field_map(extract_fields_from_text(ocr_text or ""))
    refreshed_amount = (refreshed_fields.get("Amount") or "").strip()
    refreshed_digits = _digits_only(refreshed_amount)
    if refreshed_digits and refreshed_digits != reference_digits:
        return refreshed_amount

    return amount_text


def _normalize_text(value: str | None) -> str:
    return re.sub(r"[^A-Z0-9]", "", (value or "").upper())


def _parse_date(value: str | None) -> datetime | None:
    if not value or value == "Not found":
        return None
    cleaned = " ".join(value.replace(",", " ").split())
    formats = [
        "%B %d %Y",
        "%b %d %Y",
        "%Y-%m-%d",
        "%Y/%m/%d",
        "%d %B %Y",
        "%d %b %Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(cleaned, fmt)
        except ValueError:
            continue
    return None


def _get_candidate_documents(doc_id: int) -> list[dict[str, Any]]:
    query = """
        SELECT
            d.id,
            d.filename,
            d.created_at,
            MAX(CASE WHEN f.field_name = 'Document Type'
                THEN COALESCE(NULLIF(f.corrected_value, ''), f.extracted_value) END) AS document_type,
            MAX(CASE WHEN f.field_name = 'Vendor'
                THEN COALESCE(NULLIF(f.corrected_value, ''), f.extracted_value) END) AS vendor,
            MAX(CASE WHEN f.field_name = 'Amount'
                THEN COALESCE(NULLIF(f.corrected_value, ''), f.extracted_value) END) AS amount,
            MAX(CASE WHEN f.field_name = 'Reference'
                THEN COALESCE(NULLIF(f.corrected_value, ''), f.extracted_value) END) AS reference,
            MAX(CASE WHEN f.field_name = 'Document Date'
                THEN COALESCE(NULLIF(f.corrected_value, ''), f.extracted_value) END) AS document_date
        FROM document_uploads d
        LEFT JOIN extracted_fields f ON f.document_id = d.id
        WHERE d.id <> %s
        GROUP BY d.id, d.filename, d.created_at
        ORDER BY d.created_at DESC
    """
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(query, (doc_id,))
            return cur.fetchall()


def _select_comparison_document(
    doc_id: int, fields: dict[str, str]
) -> dict[str, Any] | None:
    document_type = (fields.get("Document Type") or "").strip()
    vendor = fields.get("Vendor")
    amount_value = _parse_amount(fields.get("Amount"))
    reference = fields.get("Reference")
    doc_date = _parse_date(fields.get("Document Date"))

    if document_type == "Invoice":
        target_types = {"Purchase Order"}
    elif "Voucher" in document_type:
        target_types = {"Invoice", "Purchase Order"}
    elif document_type == "Purchase Order":
        target_types = {"Invoice"}
    else:
        target_types = set()

    best_match = None
    best_score = -1.0
    for candidate in _get_candidate_documents(doc_id):
        candidate_type = (candidate.get("document_type") or "").strip()
        if target_types and candidate_type not in target_types:
            continue

        score = 0.0
        if _normalize_text(candidate.get("vendor")) == _normalize_text(vendor):
            score += 5
        elif vendor and candidate.get("vendor") and _normalize_text(vendor) in _normalize_text(candidate.get("vendor")):
            score += 3

        if reference and candidate.get("reference"):
            if _normalize_text(reference) == _normalize_text(candidate.get("reference")):
                score += 4

        candidate_amount = _parse_amount(candidate.get("amount"))
        if amount_value is not None and candidate_amount is not None:
            diff = abs(amount_value - candidate_amount)
            if diff < 1:
                score += 4
            elif diff <= max(amount_value, candidate_amount) * 0.03:
                score += 3
            elif diff <= max(amount_value, candidate_amount) * 0.1:
                score += 1.5

        candidate_date = _parse_date(candidate.get("document_date"))
        if doc_date and candidate_date:
            days_diff = abs((doc_date - candidate_date).days)
            if days_diff <= 3:
                score += 2
            elif days_diff <= 10:
                score += 1

        if score > best_score:
            best_score = score
            best_match = candidate

    return best_match if best_score >= 3 else None


def _build_mismatch_record(
    doc_id: int,
    filename: str,
    fields: dict[str, str],
    comparison: dict[str, Any] | None,
    ocr_text: str | None = None,
) -> dict[str, Any]:
    document_type = (fields.get("Document Type") or "Unclassified").strip()
    amount_text = _safe_mismatch_amount_text(fields, ocr_text)
    amount_value = _parse_amount(amount_text)
    reference = (fields.get("Reference") or "").strip()
    record_label = reference if reference and reference != "Not found" else filename
    expected_amount_value = _parse_amount(comparison.get("amount") if comparison else None)
    expected_amount_text = (
        f"{expected_amount_value:,.2f}" if expected_amount_value is not None else None
    )
    variance_value = (
        round(amount_value - expected_amount_value, 2)
        if amount_value is not None and expected_amount_value is not None
        else None
    )
    variance_text = f"{variance_value:,.2f}" if variance_value is not None else None

    if comparison:
        comparison_type = (comparison.get("document_type") or "Comparison Document").strip()
        context_label = f"{document_type} vs {comparison_type}"
        if variance_value is not None and abs(variance_value) >= 1:
            flag_type = "Amount Mismatch"
            status = "OPEN"
            is_active = True
            notes = (
                f"Matched against {comparison.get('filename')} using vendor, amount, "
                f"reference, and date heuristics."
            )
        else:
            flag_type = "Matched Review"
            status = "MATCHED"
            is_active = False
            notes = f"Matched against {comparison.get('filename')} with no material variance."
        confidence = min(
            0.98,
            0.78
            + (0.08 if comparison.get("vendor") else 0)
            + (0.08 if expected_amount_value is not None else 0),
        )
    elif "Voucher" in document_type:
        flag_type = "Voucher Review"
        context_label = "Voucher Validation"
        status = "OPEN"
        confidence = 0.82
        is_active = True
        notes = "No comparison document matched yet. Waiting for invoice or purchase order candidate."
    else:
        flag_type = "Pending Sync"
        context_label = "External Document Check"
        status = "PENDING"
        confidence = 0.72
        is_active = False
        notes = "No comparison document matched yet."

    return {
        "document_id": doc_id,
        "comparison_document_id": comparison.get("id") if comparison else None,
        "record_label": record_label,
        "flag_type": flag_type,
        "context_label": context_label,
        "status": status,
        "amount_text": amount_text,
        "amount_value": amount_value,
        "expected_amount_text": expected_amount_text,
        "expected_amount_value": expected_amount_value,
        "variance_text": variance_text,
        "variance_value": variance_value,
        "confidence": confidence,
        "notes": notes,
        "is_active": is_active,
    }


def upsert_mismatch_check(doc_id: int, filename: str, fields: list[dict[str, Any]]) -> None:
    field_map = _coalesced_field_map(fields)
    ocr_row = get_ocr_by_id(doc_id)
    comparison = _select_comparison_document(doc_id, field_map)
    record = _build_mismatch_record(
        doc_id,
        filename,
        field_map,
        comparison,
        ocr_row.get("ocr_text") if ocr_row else None,
    )
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT status, notes
                FROM mismatch_checks
                WHERE document_id = %s
                """,
                (doc_id,),
            )
            existing = cur.fetchone()

            # Keep analyst decisions stable across queue/detail refreshes.
            if existing and existing["status"] in {"RESOLVED", "IGNORED"}:
                record["status"] = existing["status"]
                record["is_active"] = False
                if existing.get("notes"):
                    record["notes"] = existing["notes"]

            cur.execute(
                """
                INSERT INTO mismatch_checks (
                    document_id,
                    comparison_document_id,
                    record_label,
                    flag_type,
                    context_label,
                    status,
                    amount_text,
                    amount_value,
                    expected_amount_text,
                    expected_amount_value,
                    variance_text,
                    variance_value,
                    confidence,
                    notes,
                    is_active,
                    updated_at
                )
                VALUES (
                    %(document_id)s,
                    %(comparison_document_id)s,
                    %(record_label)s,
                    %(flag_type)s,
                    %(context_label)s,
                    %(status)s,
                    %(amount_text)s,
                    %(amount_value)s,
                    %(expected_amount_text)s,
                    %(expected_amount_value)s,
                    %(variance_text)s,
                    %(variance_value)s,
                    %(confidence)s,
                    %(notes)s,
                    %(is_active)s,
                    NOW()
                )
                ON CONFLICT (document_id) DO UPDATE SET
                    comparison_document_id = EXCLUDED.comparison_document_id,
                    record_label = EXCLUDED.record_label,
                    flag_type = EXCLUDED.flag_type,
                    context_label = EXCLUDED.context_label,
                    status = EXCLUDED.status,
                    amount_text = EXCLUDED.amount_text,
                    amount_value = EXCLUDED.amount_value,
                    expected_amount_text = EXCLUDED.expected_amount_text,
                    expected_amount_value = EXCLUDED.expected_amount_value,
                    variance_text = EXCLUDED.variance_text,
                    variance_value = EXCLUDED.variance_value,
                    confidence = EXCLUDED.confidence,
                    notes = EXCLUDED.notes,
                    is_active = EXCLUDED.is_active,
                    updated_at = NOW()
                """,
                record,
            )
        conn.commit()


def sync_mismatch_for_document(doc_id: int) -> None:
    row = get_ocr_by_id(doc_id)
    if not row:
        return
    fields = get_fields(doc_id)
    if not fields:
        fields = extract_fields_from_text(row.get("ocr_text", ""))
        upsert_extracted_fields(doc_id, fields)
    upsert_mismatch_check(doc_id, row["filename"], fields)


def sync_all_mismatch_checks() -> int:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("SELECT id FROM document_uploads ORDER BY created_at DESC")
            rows = cur.fetchall()
    for row in rows:
        sync_mismatch_for_document(row["id"])
    return len(rows)


def get_mismatch_queue() -> list[dict[str, Any]]:
    query = """
        SELECT
            m.id,
            m.document_id,
            m.record_label AS label,
            m.flag_type AS flag,
            m.context_label AS context,
            m.status,
            m.amount_text AS amount,
            m.expected_amount_text,
            m.variance_text,
            m.confidence,
            m.is_active AS active,
            m.created_at,
            d.filename,
            d.folder
        FROM mismatch_checks m
        JOIN document_uploads d ON d.id = m.document_id
        ORDER BY m.updated_at DESC, m.created_at DESC
        LIMIT 12
    """
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(query)
            rows = cur.fetchall()
    return rows


def get_mismatch_detail(mismatch_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT
                    m.id,
                    m.document_id,
                    m.comparison_document_id,
                    m.record_label AS label,
                    m.flag_type AS flag,
                    m.context_label AS context,
                    m.status,
                    m.amount_text AS amount,
                    m.amount_value,
                    m.expected_amount_text,
                    m.expected_amount_value,
                    m.variance_text,
                    m.variance_value,
                    m.confidence,
                    m.notes,
                    m.is_active AS active,
                    m.created_at,
                    m.updated_at,
                    d.filename,
                    d.folder
                FROM mismatch_checks m
                JOIN document_uploads d ON d.id = m.document_id
                WHERE m.id = %s
                """,
                (mismatch_id,),
            )
            mismatch = cur.fetchone()
            if not mismatch:
                return None

            cur.execute(
                """
                SELECT field_name, extracted_value, corrected_value, confidence
                FROM extracted_fields
                WHERE document_id = %s
                ORDER BY id
                """,
                (mismatch["document_id"],),
            )
            document_fields = cur.fetchall()

            comparison_fields: list[dict[str, Any]] = []
            comparison_document = None
            if mismatch.get("comparison_document_id"):
                cur.execute(
                    """
                    SELECT id, filename, folder
                    FROM document_uploads
                    WHERE id = %s
                    """,
                    (mismatch["comparison_document_id"],),
                )
                comparison_document = cur.fetchone()
                cur.execute(
                    """
                    SELECT field_name, extracted_value, corrected_value, confidence
                    FROM extracted_fields
                    WHERE document_id = %s
                    ORDER BY id
                    """,
                    (mismatch["comparison_document_id"],),
                )
                comparison_fields = cur.fetchall()

    return {
        "mismatch": mismatch,
        "document_fields": document_fields,
        "comparison_document": comparison_document,
        "comparison_fields": comparison_fields,
    }


def _get_mismatch_document_id(mismatch_id: int) -> int | None:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT document_id FROM mismatch_checks WHERE id = %s", (mismatch_id,))
            row = cur.fetchone()
    return row[0] if row else None


def update_mismatch_status(mismatch_id: int, status: str, notes: str | None = None) -> dict[str, Any] | None:
    normalized = status.strip().upper()
    allowed = {"OPEN", "PENDING", "MATCHED", "RESOLVED", "IGNORED"}
    if normalized not in allowed:
        raise HTTPException(status_code=400, detail="Invalid mismatch status.")

    is_active = normalized in {"OPEN", "PENDING"}
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            if notes is None:
                cur.execute(
                    """
                    UPDATE mismatch_checks
                    SET status = %s,
                        is_active = %s,
                        updated_at = NOW()
                    WHERE id = %s
                    RETURNING id
                    """,
                    (normalized, is_active, mismatch_id),
                )
            else:
                cur.execute(
                    """
                    UPDATE mismatch_checks
                    SET status = %s,
                        is_active = %s,
                        notes = %s,
                        updated_at = NOW()
                    WHERE id = %s
                    RETURNING id
                    """,
                    (normalized, is_active, notes, mismatch_id),
                )
            row = cur.fetchone()
        conn.commit()
    if not row:
        return None
    return get_mismatch_detail(mismatch_id)


MISSING_ALERT_REQUIRED_FIELDS = [
    "Document Type",
    "Vendor",
    "Document Date",
    "Amount",
    "Reference",
]


def _is_missing_field_value(field_name: str, value: str | None) -> bool:
    normalized = (value or "").strip()
    if not normalized:
        return True

    upper = normalized.upper()
    if upper in {"NOT FOUND", "UNKNOWN", "N/A", "NA", "NONE", "NULL", "-", "--"}:
        return True
    if field_name == "Document Type" and upper == "UNCLASSIFIED":
        return True
    if field_name == "Amount" and _parse_amount(normalized) is None:
        return True
    return False


def _missing_field_priority(missing_count: int) -> str:
    if missing_count >= 3:
        return "High"
    if missing_count >= 2:
        return "Medium"
    return "Low"


def _missing_field_suggested_source(missing_fields: list[str]) -> str:
    if "Reference" in missing_fields:
        return "Document header or voucher number block"
    if "Amount" in missing_fields:
        return "Total/amount section and footer amount line"
    if "Vendor" in missing_fields:
        return "Vendor master and document letterhead"
    if "Document Date" in missing_fields:
        return "Header date line near the document title"
    return "OCR text and extracted metadata review"


def _missing_field_snapshot(doc_id: int) -> dict[str, Any] | None:
    row = get_ocr_by_id(doc_id)
    if not row:
        return None

    fields = get_fields(doc_id)
    if not fields:
        fields = extract_fields_from_text(row.get("ocr_text", ""))
        upsert_extracted_fields(doc_id, fields)

    field_map = _coalesced_field_map(fields)
    missing_fields = [
        field_name
        for field_name in MISSING_ALERT_REQUIRED_FIELDS
        if _is_missing_field_value(field_name, field_map.get(field_name))
    ]
    reference = (field_map.get("Reference") or "").strip()
    label = reference if not _is_missing_field_value("Reference", reference) else row["filename"]
    vendor = field_map.get("Vendor") or "Unknown"

    confidence_values = [
        float(item.get("confidence"))
        for item in fields
        if item.get("confidence") is not None
    ]
    confidence = (
        round(sum(confidence_values) / len(confidence_values), 4)
        if confidence_values
        else 0.0
    )

    return {
        "document": row,
        "fields": fields,
        "field_map": field_map,
        "missing_fields": missing_fields,
        "missing_count": len(missing_fields),
        "priority": _missing_field_priority(len(missing_fields)),
        "suggested_source": _missing_field_suggested_source(missing_fields),
        "confidence": confidence,
        "label": label,
        "vendor": vendor,
    }


def upsert_missing_field_alert(doc_id: int, fields: list[dict[str, Any]]) -> None:
    field_map = _coalesced_field_map(fields)
    missing_fields = [
        field_name
        for field_name in MISSING_ALERT_REQUIRED_FIELDS
        if _is_missing_field_value(field_name, field_map.get(field_name))
    ]
    has_missing = len(missing_fields) > 0
    default_status = "OPEN" if has_missing else "RESOLVED"
    default_active = has_missing
    default_notes = (
        "Missing fields detected from extracted values."
        if has_missing
        else "All required fields are available."
    )

    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT status, notes
                FROM missing_field_alerts
                WHERE document_id = %s
                """,
                (doc_id,),
            )
            existing = cur.fetchone()

            status = default_status
            is_active = default_active
            notes = default_notes

            if existing:
                current_status = (existing.get("status") or "").strip().upper()
                if has_missing and current_status in {"IN_REVIEW", "RESOLVED"}:
                    status = current_status
                    is_active = current_status != "RESOLVED"
                if existing.get("notes"):
                    notes = existing["notes"]

            cur.execute(
                """
                INSERT INTO missing_field_alerts (
                    document_id,
                    status,
                    notes,
                    is_active,
                    updated_at
                )
                VALUES (%s, %s, %s, %s, NOW())
                ON CONFLICT (document_id) DO UPDATE SET
                    status = EXCLUDED.status,
                    notes = EXCLUDED.notes,
                    is_active = EXCLUDED.is_active,
                    updated_at = NOW()
                """,
                (doc_id, status, notes, is_active),
            )
        conn.commit()


def sync_missing_field_alert_for_document(doc_id: int) -> None:
    row = get_ocr_by_id(doc_id)
    if not row:
        return
    fields = get_fields(doc_id)
    if not fields:
        fields = extract_fields_from_text(row.get("ocr_text", ""))
        upsert_extracted_fields(doc_id, fields)
    upsert_missing_field_alert(doc_id, fields)


def sync_all_missing_field_alerts() -> int:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("SELECT id FROM document_uploads ORDER BY created_at DESC")
            rows = cur.fetchall()
    for row in rows:
        sync_missing_field_alert_for_document(row["id"])
    return len(rows)


def get_missing_field_alert_queue() -> list[dict[str, Any]]:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT
                    a.id,
                    a.document_id,
                    a.status,
                    a.notes,
                    a.is_active,
                    a.created_at,
                    a.updated_at
                FROM missing_field_alerts a
                ORDER BY a.updated_at DESC, a.created_at DESC
                LIMIT 20
                """
            )
            alert_rows = cur.fetchall()

    queue: list[dict[str, Any]] = []
    for alert in alert_rows:
        snapshot = _missing_field_snapshot(alert["document_id"])
        if not snapshot:
            continue
        queue.append(
            {
                "id": alert["id"],
                "document_id": alert["document_id"],
                "label": snapshot["label"],
                "vendor": snapshot["vendor"],
                "received_at": snapshot["document"].get("created_at"),
                "priority": snapshot["priority"],
                "status": alert["status"],
                "confidence": snapshot["confidence"],
                "missing_fields": snapshot["missing_fields"],
                "missing_count": snapshot["missing_count"],
                "suggested_source": snapshot["suggested_source"],
                "notes": alert.get("notes"),
                "active": alert["is_active"],
            }
        )
    return queue


def get_missing_field_alert_detail(alert_id: int) -> dict[str, Any] | None:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                SELECT id, document_id, status, notes, is_active, created_at, updated_at
                FROM missing_field_alerts
                WHERE id = %s
                """,
                (alert_id,),
            )
            alert = cur.fetchone()
    if not alert:
        return None

    snapshot = _missing_field_snapshot(alert["document_id"])
    if not snapshot:
        return None

    document = snapshot["document"]
    return {
        "alert": {
            "id": alert["id"],
            "document_id": alert["document_id"],
            "label": snapshot["label"],
            "vendor": snapshot["vendor"],
            "priority": snapshot["priority"],
            "status": alert["status"],
            "confidence": snapshot["confidence"],
            "missing_fields": snapshot["missing_fields"],
            "missing_count": snapshot["missing_count"],
            "suggested_source": snapshot["suggested_source"],
            "notes": alert.get("notes"),
            "active": alert["is_active"],
            "created_at": alert["created_at"],
            "updated_at": alert["updated_at"],
        },
        "document": {
            "id": document["id"],
            "filename": document["filename"],
            "folder": document.get("folder"),
            "created_at": document.get("created_at"),
        },
        "document_fields": snapshot["fields"],
    }


def get_missing_field_alert_by_document(doc_id: int) -> dict[str, Any] | None:
    sync_missing_field_alert_for_document(doc_id)
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                "SELECT id FROM missing_field_alerts WHERE document_id = %s",
                (doc_id,),
            )
            row = cur.fetchone()
    if not row:
        return None
    return get_missing_field_alert_detail(row["id"])


def get_duplicate_upload_queue(limit: int = 50) -> dict[str, Any]:
    limit = max(1, min(int(limit or 50), 200))
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                WITH duplicate_groups AS (
                    SELECT
                        filename,
                        COALESCE(folder, 'Uncategorized') AS folder,
                        COUNT(*) AS duplicate_count,
                        MAX(created_at) AS latest_at
                    FROM document_uploads
                    GROUP BY filename, COALESCE(folder, 'Uncategorized')
                    HAVING COUNT(*) > 1
                ),
                duplicate_docs AS (
                    SELECT
                        d.id,
                        d.filename,
                        COALESCE(d.folder, 'Uncategorized') AS folder,
                        d.created_at
                    FROM document_uploads d
                    INNER JOIN duplicate_groups g
                        ON g.filename = d.filename
                       AND g.folder = COALESCE(d.folder, 'Uncategorized')
                )
                SELECT
                    g.filename,
                    g.folder,
                    g.duplicate_count,
                    g.latest_at,
                    JSON_AGG(
                        JSON_BUILD_OBJECT(
                            'id', dd.id,
                            'created_at', dd.created_at
                        )
                        ORDER BY dd.created_at DESC
                    ) AS documents
                FROM duplicate_groups g
                INNER JOIN duplicate_docs dd
                    ON dd.filename = g.filename
                   AND dd.folder = g.folder
                GROUP BY g.filename, g.folder, g.duplicate_count, g.latest_at
                ORDER BY g.latest_at DESC
                LIMIT %s
                """,
                (limit,),
            )
            rows = cur.fetchall()

    payment: list[dict[str, Any]] = []
    disbursement: list[dict[str, Any]] = []
    other: list[dict[str, Any]] = []

    for row in rows:
        item = {
            "filename": row.get("filename"),
            "folder": row.get("folder"),
            "count": int(row.get("duplicate_count") or 0),
            "latest_at": row.get("latest_at"),
            "documents": row.get("documents") or [],
        }
        folder = str(item.get("folder") or "").strip().lower()
        if folder == "payment voucher":
            payment.append(item)
        elif folder == "disbursement voucher":
            disbursement.append(item)
        else:
            other.append(item)

    return {
        "payment": payment,
        "disbursement": disbursement,
        "other": other,
        "total": len(payment) + len(disbursement) + len(other),
    }


def update_missing_field_alert_status(
    alert_id: int, status: str, notes: str | None = None
) -> dict[str, Any] | None:
    normalized = status.strip().upper()
    allowed = {"OPEN", "IN_REVIEW", "RESOLVED"}
    if normalized not in allowed:
        raise HTTPException(status_code=400, detail="Invalid missing field alert status.")

    is_active = normalized != "RESOLVED"
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            if notes is None:
                cur.execute(
                    """
                    UPDATE missing_field_alerts
                    SET status = %s,
                        is_active = %s,
                        updated_at = NOW()
                    WHERE id = %s
                    RETURNING id
                    """,
                    (normalized, is_active, alert_id),
                )
            else:
                cur.execute(
                    """
                    UPDATE missing_field_alerts
                    SET status = %s,
                        is_active = %s,
                        notes = %s,
                        updated_at = NOW()
                    WHERE id = %s
                    RETURNING id
                    """,
                    (normalized, is_active, notes, alert_id),
                )
            row = cur.fetchone()
        conn.commit()
    if not row:
        return None
    return get_missing_field_alert_detail(alert_id)


# --- PROJECT MOBILIZATION FEATURES ---

def get_tasks(user_id: int, role: str) -> list[dict[str, Any]]:
    # CEO and Admin see everything. Employees see only their own.
    query = """
        SELECT t.id, t.title, t.description, t.status, t.deadline, t.created_at,
               u_creator.full_name as creator_name,
               u_assignee.full_name as assignee_name
        FROM tasks t
        JOIN users u_creator ON t.creator_id = u_creator.id
        JOIN users u_assignee ON t.assignee_id = u_assignee.id
    """
    params = []
    if role not in ('admin', 'ceo', 'vp'):
        query += " WHERE t.assignee_id = %s"
        params.append(user_id)
    
    query += " ORDER BY t.deadline ASC, t.created_at DESC"
    
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(query, params)
            return cur.fetchall()

def create_task(creator_id: int, assignee_id: int, title: str, description: str | None, deadline: str | None):
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                """
                INSERT INTO tasks (creator_id, assignee_id, title, description, deadline)
                VALUES (%s, %s, %s, %s, %s)
                RETURNING id
                """,
                (creator_id, assignee_id, title, description, deadline)
            )
            row = cur.fetchone()
        conn.commit()
    return row

def update_task_status(task_id: int, status: str):
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE tasks SET status = %s, updated_at = NOW() WHERE id = %s",
                (status, task_id)
            )
        conn.commit()

def get_taxonomy_data():
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("SELECT id, category, description, naming_convention FROM document_taxonomy ORDER BY category")
            return cur.fetchall()

@app.get("/api/tasks")
def api_get_tasks(user_id: int, role: str) -> JSONResponse:
    return JSONResponse(jsonable_encoder({"tasks": get_tasks(user_id, role)}))

@app.post("/api/tasks")
def api_create_task(payload: dict[str, Any]) -> JSONResponse:
    row = create_task(
        payload["creator_id"],
        payload["assignee_id"],
        payload["title"],
        payload.get("description"),
        payload.get("deadline")
    )
    return JSONResponse({"id": row["id"]})

@app.patch("/api/tasks/{task_id}")
def api_update_task(task_id: int, payload: dict[str, Any]) -> JSONResponse:
    if "status" in payload:
        update_task_status(task_id, payload["status"])
    return JSONResponse({"status": "updated"})

@app.delete("/api/tasks/{task_id}")
def api_delete_task(task_id: int) -> JSONResponse:
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM tasks WHERE id = %s", (task_id,))
        conn.commit()
    return JSONResponse({"status": "deleted"})

@app.get("/api/taxonomy")
def api_get_taxonomy() -> JSONResponse:
    return JSONResponse(jsonable_encoder({"taxonomy": get_taxonomy_data()}))

@app.get("/api/repository/files")
def api_get_repository_files() -> JSONResponse:
    # Group files by folder for Repository Setup
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("SELECT id, filename, folder, size, created_at FROM document_uploads ORDER BY folder, created_at DESC")
            rows = cur.fetchall()
    
    grouped: dict[str, list] = {}
    for row in rows:
        f = row["folder"] or "Unclassified"
        if f not in grouped: grouped[f] = []
        grouped[f].append(row)
    
    return JSONResponse(jsonable_encoder({"folders": grouped}))

@app.on_event("startup")
def startup_event() -> None:
    init_db()
    sync_all_mismatch_checks()
    sync_all_missing_field_alerts()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/ocr")
async def ocr_file(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename.")

    file_path = UPLOAD_DIR / file.filename
    file_bytes = await file.read()
    with file_path.open("wb") as buffer:
        buffer.write(file_bytes)

    text = run_ocr(file_path)
    record = save_document(
        filename=file.filename,
        content_type=file.content_type,
        size=len(file_bytes),
        file_bytes=file_bytes,
        ocr_text=text,
    )
    return {"filename": file.filename, "text": text, "record": record}


@app.post("/ocr-from-upload")
async def ocr_from_upload(payload: dict[str, Any]) -> dict[str, Any]:
    doc_id = payload.get("id")
    if not doc_id:
        raise HTTPException(status_code=400, detail="Missing id.")
    row = get_ocr_by_id(int(doc_id))
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    return {"id": row["id"], "filename": row["filename"], "text": row["ocr_text"] or ""}


@app.get("/uploads")
def uploads(folder: str | None = None, search: str | None = None) -> JSONResponse:
    rows = list_uploads(folder, search)
    return JSONResponse(jsonable_encoder({"uploads": rows}))


@app.get("/document-search")
def document_search(query: str | None = None, limit: int = 12) -> JSONResponse:
    rows = search_documents(query=query, limit=limit)
    return JSONResponse(jsonable_encoder({"rows": rows}))


@app.get("/chat-threads")
def chat_threads(limit: int = 20) -> JSONResponse:
    rows = list_chat_threads(limit=limit)
    return JSONResponse(jsonable_encoder({"threads": rows}))


@app.post("/chat-threads/upsert")
def chat_threads_upsert(payload: dict[str, Any]) -> JSONResponse:
    thread = upsert_chat_thread(payload)
    return JSONResponse(jsonable_encoder({"thread": thread}))


@app.get("/prompt-policies")
def prompt_policies() -> JSONResponse:
    rows = get_prompt_policies()
    return JSONResponse(jsonable_encoder({"policies": rows}))


@app.post("/prompt-policies/toggle")
def prompt_policies_toggle(payload: dict[str, Any]) -> JSONResponse:
    policy_key = str(payload.get("policy_key") or "default_guardrails")
    enabled = bool(payload.get("enabled"))
    row = toggle_prompt_policy(policy_key, enabled)
    if not row:
        raise HTTPException(status_code=404, detail="Prompt policy not found.")
    return JSONResponse(jsonable_encoder({"policy": row}))


@app.post("/auth/register")
def auth_register(payload: dict[str, Any]) -> JSONResponse:
    name = str(payload.get("name") or "").strip()
    email = str(payload.get("email") or "").strip()
    password = str(payload.get("password") or "")
    role = _normalize_role(str(payload.get("role") or "employee"))
    job_title = _normalize_job_title(
        str(payload.get("job_title") or payload.get("jobTitle") or "Operation Staff")
    )
    job_titles = _coerce_job_titles(payload, fallback=job_title)

    if not name or not email or not password:
        raise HTTPException(status_code=400, detail="Name, email, and password are required.")

    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

    existing = _get_user_by_email(email)
    if existing:
        raise HTTPException(status_code=409, detail="Email already registered.")

    row = _create_user_account(
        name=name,
        email=email,
        password=password,
        role=role,
        job_title=job_title,
        job_titles=job_titles,
    )
    return JSONResponse(jsonable_encoder({"user": _serialize_user(row)}))


@app.post("/auth/login")
def auth_login(payload: dict[str, Any]) -> JSONResponse:
    email = str(payload.get("email") or "").strip()
    password = str(payload.get("password") or "")

    if not email or not password:
        raise HTTPException(status_code=400, detail="Email and password are required.")

    row = _get_user_by_email(email)
    if not row or not _verify_password(password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return JSONResponse(jsonable_encoder({"user": _serialize_user(row)}))


@app.post("/auth/check-email")
def auth_check_email(payload: dict[str, Any]) -> JSONResponse:
    email = str(payload.get("email") or "").strip()
    if not email:
        raise HTTPException(status_code=400, detail="Email is required.")

    row = _get_user_by_email(email)
    if not row:
        return JSONResponse({"exists": False, "user": None})
    return JSONResponse(jsonable_encoder({"exists": True, "user": _serialize_user(row)}))


@app.get("/auth/users")
def auth_users() -> JSONResponse:
    rows = _list_user_accounts()
    return JSONResponse(jsonable_encoder({"users": [_serialize_user(row) for row in rows]}))


@app.post("/auth/profile-image")
def auth_profile_image(payload: dict[str, Any]) -> JSONResponse:
    email = str(payload.get("email") or "").strip()
    profile_image_data = payload.get("profile_image_data")

    if not email:
        raise HTTPException(status_code=400, detail="Email is required.")

    if profile_image_data is not None and not isinstance(profile_image_data, str):
        raise HTTPException(status_code=400, detail="Profile image payload must be a string or null.")

    row = _update_user_profile_image(email, profile_image_data)
    if not row:
        raise HTTPException(status_code=404, detail="User not found.")

    return JSONResponse(jsonable_encoder({"user": _serialize_user(row)}))


@app.get("/mismatch-checks/queue")
def mismatch_checks_queue() -> JSONResponse:
    sync_all_mismatch_checks()
    return JSONResponse(jsonable_encoder({"queue": get_mismatch_queue()}))


@app.get("/mismatch-checks/{mismatch_id}")
def mismatch_checks_detail(mismatch_id: int) -> JSONResponse:
    document_id = _get_mismatch_document_id(mismatch_id)
    if document_id:
        sync_mismatch_for_document(document_id)
    detail = get_mismatch_detail(mismatch_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Mismatch record not found.")
    return JSONResponse(jsonable_encoder(detail))


@app.post("/mismatch-checks/{mismatch_id}/status")
def mismatch_checks_update_status(mismatch_id: int, payload: dict[str, Any]) -> JSONResponse:
    detail = update_mismatch_status(
        mismatch_id,
        payload.get("status", ""),
        payload.get("notes"),
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Mismatch record not found.")
    return JSONResponse(jsonable_encoder(detail))


@app.get("/missing-field-alerts/queue")
def missing_field_alerts_queue() -> JSONResponse:
    sync_all_missing_field_alerts()
    return JSONResponse(jsonable_encoder({"queue": get_missing_field_alert_queue()}))


@app.get("/duplicate-detection/queue")
def duplicate_detection_queue(limit: int = 50) -> JSONResponse:
    return JSONResponse(jsonable_encoder({"queue": get_duplicate_upload_queue(limit=limit)}))


@app.delete("/uploads/{doc_id}")
def delete_upload(doc_id: int) -> JSONResponse:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(
                "SELECT filename FROM document_uploads WHERE id = %s",
                (doc_id,),
            )
            row = cur.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Document not found.")

            cur.execute(
                "DELETE FROM document_uploads WHERE id = %s RETURNING id",
                (doc_id,),
            )
            deleted = cur.fetchone()
        conn.commit()

    if not deleted:
        raise HTTPException(status_code=404, detail="Document not found.")

    filename = row.get("filename")
    try:
        if filename:
            file_path = UPLOAD_DIR / str(filename)
            if file_path.exists():
                file_path.unlink(missing_ok=True)
    except Exception:
        # DB is the source of truth; ignore filesystem cleanup issues.
        pass

    return JSONResponse(jsonable_encoder({"deleted": True, "id": doc_id}))


@app.get("/missing-field-alerts/{alert_id}")
def missing_field_alerts_detail(alert_id: int) -> JSONResponse:
    detail = get_missing_field_alert_detail(alert_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Missing field alert not found.")
    return JSONResponse(jsonable_encoder(detail))


@app.get("/missing-field-alerts/by-document/{doc_id}")
def missing_field_alert_by_document(doc_id: int) -> JSONResponse:
    detail = get_missing_field_alert_by_document(doc_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Missing field alert not found.")
    return JSONResponse(jsonable_encoder(detail))


@app.post("/missing-field-alerts/{alert_id}/status")
def missing_field_alerts_update_status(alert_id: int, payload: dict[str, Any]) -> JSONResponse:
    detail = update_missing_field_alert_status(
        alert_id,
        payload.get("status", ""),
        payload.get("notes"),
    )
    if not detail:
        raise HTTPException(status_code=404, detail="Missing field alert not found.")
    return JSONResponse(jsonable_encoder(detail))


@app.post("/classify/run")
def classify_all() -> JSONResponse:
    with get_conn() as conn:
        with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("SELECT id, filename, ocr_text FROM document_uploads")
            rows = cur.fetchall()
            for row in rows:
                extracted_fields = extract_fields_from_text(row.get("ocr_text", ""))
                doc_type = next(
                    (
                        f["extracted_value"]
                        for f in extracted_fields
                        if f["field_name"] == "Document Type"
                    ),
                    "",
                )
                folder = infer_folder_from_text(
                    row.get("ocr_text", ""), row["filename"], doc_type
                )
                cur.execute(
                    "UPDATE document_uploads SET folder = %s WHERE id = %s",
                    (folder, row["id"]),
                )
                _index_document_in_rag(
                    doc_id=row["id"],
                    filename=row["filename"],
                    ocr_text=row.get("ocr_text"),
                    fields=extracted_fields,
                    folder=folder,
                    created_at=None,
                )
        conn.commit()
    sync_all_mismatch_checks()
    sync_all_missing_field_alerts()
    return JSONResponse({"updated": len(rows)})


@app.post("/extract-fields")
def extract_fields(payload: dict[str, Any]) -> JSONResponse:
    doc_id = payload.get("id")
    if not doc_id:
        raise HTTPException(status_code=400, detail="Missing id.")
    row = get_ocr_by_id(int(doc_id))
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    fields = extract_fields_from_text(row.get("ocr_text", ""))
    upsert_extracted_fields(int(doc_id), fields)
    upsert_mismatch_check(int(doc_id), row["filename"], fields)
    upsert_missing_field_alert(int(doc_id), fields)
    _index_document_in_rag(
        doc_id=int(doc_id),
        filename=row["filename"],
        ocr_text=row.get("ocr_text"),
        fields=fields,
        folder=row.get("folder"),
        created_at=row.get("created_at"),
    )
    return JSONResponse({"fields": fields})


@app.get("/fields/{doc_id}")
def fields(doc_id: int) -> JSONResponse:
    return JSONResponse(jsonable_encoder({"fields": get_fields(doc_id)}))


@app.post("/fields/{doc_id}")
def save_fields(doc_id: int, payload: dict[str, Any]) -> JSONResponse:
    updates = payload.get("fields", [])
    update_corrections(doc_id, updates)
    sync_mismatch_for_document(doc_id)
    sync_missing_field_alert_for_document(doc_id)
    row = get_ocr_by_id(doc_id)
    if row:
        _index_document_in_rag(
            doc_id=doc_id,
            filename=row["filename"],
            ocr_text=row.get("ocr_text"),
            fields=get_fields(doc_id),
            folder=row.get("folder"),
            created_at=row.get("created_at"),
        )
    return JSONResponse({"status": "saved"})


@app.get("/preview/{doc_id}")
def preview(doc_id: int) -> Response:
    row = get_file_by_id(doc_id)
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    content_type = row.get("content_type") or "application/octet-stream"
    return Response(content=row["file_bytes"], media_type=content_type)


@app.get("/ocr-text/{doc_id}")
def ocr_text(doc_id: int) -> JSONResponse:
    row = get_ocr_by_id(doc_id)
    if not row:
        raise HTTPException(status_code=404, detail="Document not found.")
    return JSONResponse({"id": row["id"], "text": row.get("ocr_text", "")})


@app.post("/admin/reset")
def reset_db(payload: dict[str, Any]) -> JSONResponse:
    if payload.get("confirm") != "YES":
        raise HTTPException(status_code=400, detail="Confirm with YES to reset.")
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM mismatch_checks")
            cur.execute("DELETE FROM extracted_fields")
            cur.execute("DELETE FROM document_uploads")
        conn.commit()
    return JSONResponse({"status": "cleared"})


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
