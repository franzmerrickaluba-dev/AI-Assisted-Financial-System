import os
import re
import json
from datetime import datetime

import psycopg
from dotenv import load_dotenv
from fastapi import APIRouter, Request
from langchain_core.documents import Document
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tools import Tool
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_openai import ChatOpenAI
from langchain_postgres.vectorstores import PGVector

try:
    from langchain_community.tools import TavilySearchResults
except ImportError:
    from langchain_community.tools.tavily_search import TavilySearchResults

try:
    from langchain.agents import create_agent

    USE_LEGACY_AGENT = False
except ImportError:
    from langchain.agents import AgentType, initialize_agent

    USE_LEGACY_AGENT = True

load_dotenv()

router = APIRouter()
COLLECTION_NAME = "rag_documents"

connection_str = (
    f"postgresql+psycopg://{os.getenv('DB_USER', 'postgres')}:"
    f"{os.getenv('DB_PASSWORD', '1234')}@{os.getenv('DB_HOST', 'localhost')}:"
    f"{int(os.getenv('DB_PORT', '5432'))}/{os.getenv('DB_NAME', 'aisquared_db')}"
)

query_gen_prompt = ChatPromptTemplate.from_template(
    "Rewrite the following question into 3 targeted search queries to find information "
    "about financial vouchers, invoices, and payments: {question}"
)

_embeddings = None
_vector_store = None
_retriever = None
_llm = None
_query_generator = None
_agent = None


def _load_active_prompt_policies() -> list[dict]:
    sql = """
        SELECT policy_key, label, enabled, config_json
        FROM prompt_policies
        WHERE enabled = TRUE
        ORDER BY id ASC
    """
    try:
        with psycopg.connect(**_get_db_config()) as conn:
            with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
                cur.execute(sql)
                return cur.fetchall()
    except Exception:
        return []


def _coerce_int(value: object, default: int) -> int:
    try:
        return int(value)
    except Exception:
        return default


def _coerce_str_list(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    output: list[str] = []
    for item in value:
        text = str(item or "").strip()
        if text:
            output.append(text)
    return output


def _evaluate_prompt_policies(user_input: str) -> str | None:
    active_policies = _load_active_prompt_policies()
    if not active_policies:
        return None

    normalized_input = user_input.strip()
    lowered_input = normalized_input.lower()

    for policy in active_policies:
        config = policy.get("config_json") or {}
        if isinstance(config, str):
            try:
                config = json.loads(config)
            except Exception:
                config = {}
        if not isinstance(config, dict):
            config = {}

        max_chars = _coerce_int(config.get("max_chars"), 0)
        if max_chars > 0 and len(normalized_input) > max_chars:
            return (
                f"Prompt blocked by policy: message is too long "
                f"({len(normalized_input)} chars, limit {max_chars})."
            )

        for term in _coerce_str_list(config.get("blocked_terms")):
            if term.lower() in lowered_input:
                return f'Prompt blocked by policy: disallowed phrase detected ("{term}").'

        for pattern in _coerce_str_list(config.get("blocked_patterns")):
            try:
                if re.search(pattern, normalized_input):
                    return "Prompt blocked by policy: unsafe pattern detected."
            except re.error:
                continue

    return None


def _content_to_text(content: object) -> str:
    if content is None:
        return ""
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts: list[str] = []
        for item in content:
            if isinstance(item, dict):
                text = str(item.get("text") or "").strip()
                if text:
                    parts.append(text)
            elif isinstance(item, str):
                text = item.strip()
                if text:
                    parts.append(text)
        return "\n".join(parts).strip()
    if isinstance(content, dict):
        text = str(content.get("text") or "").strip()
        if text:
            return text
    return str(content).strip()


def _looks_like_tool_payload(text: str) -> bool:
    lowered = text.lower()
    return (
        text.startswith("{")
        and "financial_document_search" in lowered
        and ("\"parameters\"" in lowered or "'parameters'" in lowered)
    )


def _extract_modern_agent_answer(response: dict, user_input: str) -> str:
    messages = response.get("messages") or []
    fallback_tool_text = ""
    normalized_user_input = (user_input or "").strip()

    for message in reversed(messages):
        message_type = str(getattr(message, "type", "")).lower()
        text = _content_to_text(getattr(message, "content", None))
        if not text:
            continue

        # Avoid returning the user's own prompt as the "answer".
        # LangChain commonly labels user prompts as "human".
        if message_type in {"human", "user"}:
            continue
        if normalized_user_input and text.strip() == normalized_user_input:
            continue

        if message_type == "tool":
            if not fallback_tool_text:
                fallback_tool_text = text
            continue

        if _looks_like_tool_payload(text):
            continue

        return text

    if fallback_tool_text:
        return fallback_tool_text

    # Final safety fallback if the model returned a raw tool call payload.
    return financial_document_search(user_input)


def _get_db_config() -> dict[str, object]:
    return {
        "dbname": os.getenv("DB_NAME", "aisquared_db"),
        "user": os.getenv("DB_USER", "postgres"),
        "password": os.getenv("DB_PASSWORD", "1234"),
        "host": os.getenv("DB_HOST", "localhost"),
        "port": int(os.getenv("DB_PORT", "5432")),
    }


def _require_openrouter_api_key() -> str:
    key = os.getenv("OPENROUTER_API_KEY")
    if not key:
        raise RuntimeError(
            "Missing OPENROUTER_API_KEY. Set it in your environment or .env file before using /api/rag/chat."
        )
    return key


def _get_vector_store():
    global _embeddings, _vector_store
    if _vector_store is None:
        _embeddings = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
        _vector_store = PGVector(
            embeddings=_embeddings,
            collection_name=COLLECTION_NAME,
            connection=connection_str,
            use_jsonb=True,
        )
    return _vector_store


def _get_retriever():
    global _retriever
    if _retriever is None:
        _retriever = _get_vector_store().as_retriever(search_kwargs={"k": 5})
    return _retriever


def _get_llm():
    global _llm
    if _llm is None:
        _llm = ChatOpenAI(
            model="meta-llama/llama-3.1-8b-instruct",
            openai_api_key=_require_openrouter_api_key(),
            openai_api_base="https://openrouter.ai/api/v1",
            temperature=0,
            max_tokens=300,
        )
    return _llm


def _get_query_generator():
    global _query_generator
    if _query_generator is None:
        _query_generator = query_gen_prompt | _get_llm() | StrOutputParser()
    return _query_generator


def _coalesced_field_value(field: dict) -> str:
    corrected = str(field.get("corrected_value") or "").strip()
    extracted = str(field.get("extracted_value") or "").strip()
    return corrected or extracted


def _build_document_text(filename: str, ocr_text: str | None, fields: list[dict] | None) -> str:
    sections = [f"Filename: {filename}"]
    has_fields = bool(fields)

    if fields:
        field_lines = []
        for field in fields:
            name = str(field.get("field_name") or "").strip()
            if not name:
                continue
            value = _coalesced_field_value(field)
            if value:
                field_lines.append(f"{name}: {value}")
        if field_lines:
            sections.append("Extracted Fields:\n" + "\n".join(field_lines))

    # Avoid indexing huge raw OCR text when we already have structured extracted fields.
    # This keeps chat responses focused on extracted fields rather than dumping OCR.
    cleaned_ocr = (ocr_text or "").strip()
    if cleaned_ocr and not has_fields:
        max_chars = 1200
        trimmed_ocr = cleaned_ocr[:max_chars]
        if len(cleaned_ocr) > max_chars:
            trimmed_ocr = trimmed_ocr.rstrip() + "\n... [truncated]"
        sections.append("OCR Text (truncated):\n" + trimmed_ocr)

    return "\n\n".join(sections)


def ingest_document_for_rag(
    doc_id: int,
    filename: str,
    ocr_text: str | None,
    fields: list[dict] | None = None,
    folder: str | None = None,
    created_at: datetime | str | None = None,
) -> None:
    text = _build_document_text(filename, ocr_text, fields)
    if not text.strip():
        return

    created_at_text = ""
    if isinstance(created_at, datetime):
        created_at_text = created_at.isoformat()
    elif created_at is not None:
        created_at_text = str(created_at)

    metadata = {
        "source": filename,
        "doc_id": int(doc_id),
        "filename": filename,
        "folder": folder or "",
        "created_at": created_at_text,
    }

    vector_store = _get_vector_store()
    try:
        vector_store.delete(filter={"doc_id": int(doc_id)})
    except Exception:
        # Keep indexing resilient even if delete-by-filter is unsupported.
        pass

    vector_store.add_documents(
        [Document(page_content=text, metadata=metadata)],
        ids=[f"doc-{int(doc_id)}"],
    )


def _extract_query_terms(query: str) -> list[str]:
    cleaned = re.sub(r"\s+", " ", query).strip()
    if not cleaned:
        return []
    tokens = [tok for tok in re.findall(r"[A-Za-z0-9./-]+", cleaned) if len(tok) >= 3]

    unique = [cleaned]
    for token in tokens:
        if token.lower() not in {item.lower() for item in unique}:
            unique.append(token)
        if len(unique) >= 8:
            break
    return unique


def _detect_folder_filter(query: str) -> str | None:
    lowered = str(query or "").lower()
    if "payment voucher" in lowered or "payment vouchers" in lowered:
        return "Payment Voucher"
    if "disbursement voucher" in lowered or "disbursement vouchers" in lowered:
        return "Disbursement Voucher"
    return None


def _strip_ocr_section(text: str) -> str:
    cleaned = (text or "").strip()
    if not cleaned:
        return ""

    lowered = cleaned.lower()
    markers = ["\n\nocr text", "\nocr text"]
    cut_idx = -1
    for marker in markers:
        idx = lowered.find(marker)
        if idx != -1:
            cut_idx = idx
            break

    if cut_idx != -1:
        cleaned = cleaned[:cut_idx].rstrip()

    max_chars = 900
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars].rstrip() + "\n... [truncated]"

    return cleaned


def _format_db_summary_line(raw: str) -> str:
    text = str(raw or "").strip()
    if not text:
        return ""

    filename = ""
    if text.startswith("[DB:") and "]" in text:
        filename = text.split("]", 1)[0].replace("[DB:", "").strip()

    parts = [part.strip() for part in text.split("|")]
    fields: dict[str, str] = {}
    for part in parts:
        if ":" not in part:
            continue
        key, value = part.split(":", 1)
        key = key.strip().lower().replace(" ", "_")
        value = value.strip()
        if key and value:
            fields[key] = value

    doc_type = fields.get("document_type", "Document")
    reference = fields.get("reference", "Reference unavailable")
    vendor = fields.get("vendor", "Vendor unavailable")
    amount = fields.get("amount", "Amount unavailable")
    doc_date = fields.get("document_date", "Date unavailable")

    # Prefer voucher date over created_at for readability.
    date_out = doc_date
    if date_out.lower() in {"not found", "unknown", "date unavailable"}:
        date_out = fields.get("created_at", date_out)

    file_out = f" (file: {filename})" if filename else ""
    return f"{doc_type} — {reference} — {vendor} — PHP {amount} — {date_out}{file_out}"


def _search_structured_financial_records(
    query: str,
    limit: int = 5,
    folder_filter: str | None = None,
) -> list[str]:
    terms = _extract_query_terms(query)
    if not terms:
        return []

    patterns = [f"%{term}%" for term in terms]
    sql = """
        SELECT
            d.id,
            d.filename,
            d.folder,
            d.created_at,
            STRING_AGG(
                DISTINCT CASE
                    WHEN ef.field_name IS NOT NULL
                    THEN ef.field_name || ': ' || COALESCE(NULLIF(ef.corrected_value, ''), NULLIF(ef.extracted_value, ''), '')
                    ELSE NULL
                END,
                ' | '
            ) AS field_summary
        FROM document_uploads d
        LEFT JOIN extracted_fields ef ON ef.document_id = d.id
        WHERE (
            d.filename ILIKE ANY(%s)
            OR COALESCE(d.ocr_text, '') ILIKE ANY(%s)
            OR EXISTS (
                SELECT 1
                FROM extracted_fields x
                WHERE x.document_id = d.id
                  AND COALESCE(NULLIF(x.corrected_value, ''), NULLIF(x.extracted_value, ''), '') ILIKE ANY(%s)
            )
        )
            {folder_clause}
        GROUP BY d.id, d.filename, d.folder, d.created_at
        ORDER BY d.created_at DESC
        LIMIT %s
    """

    folder_clause = ""
    params: list[object] = [patterns, patterns, patterns]
    if folder_filter:
        folder_clause = " AND d.folder = %s"
        params.append(folder_filter)

    sql = sql.format(folder_clause=folder_clause)
    params.append(limit)

    try:
        with psycopg.connect(**_get_db_config()) as conn:
            with conn.cursor(row_factory=psycopg.rows.dict_row) as cur:
                cur.execute(sql, tuple(params))
                rows = cur.fetchall()
    except Exception:
        return []

    results = []
    for row in rows:
        filename = row.get("filename") or "Unknown"
        doc_id = row.get("id")
        folder = row.get("folder") or "Uncategorized"
        created_at = row.get("created_at")
        summary = (row.get("field_summary") or "").strip() or "No extracted fields"
        results.append(
            f"[DB:{filename}] doc_id={doc_id} | folder={folder} | created_at={created_at} | {summary}"
        )
    return results


def financial_document_search(query: str):
    queries = [query]
    folder_filter = _detect_folder_filter(query)
    try:
        raw_queries = _get_query_generator().invoke({"question": query})
        generated = [q.strip() for q in raw_queries.split("\n") if q.strip()]
        queries.extend(generated)
    except Exception:
        # Fall back to the user's query if query expansion is unavailable.
        pass

    seen: set[str] = set()
    db_results: list[str] = []
    for q in queries:
        for item in _search_structured_financial_records(q, limit=5, folder_filter=folder_filter):
            if item in seen:
                continue
            db_results.append(item)
            seen.add(item)
        if len(db_results) >= 6:
            break

    # Prefer structured DB summaries (extracted fields) to keep responses readable.
    if db_results:
        formatted_items: list[str] = []
        for item in db_results[:6]:
            line = _format_db_summary_line(item)
            if line:
                formatted_items.append(f"- {line}")

        if not formatted_items:
            return "\n\n".join(db_results[:6])

        filter_label = folder_filter.lower() if folder_filter else "documents"
        intro = f"Here are the {filter_label} I found in the database ({len(formatted_items)}):"
        return "\n\n".join([intro, "\n".join(formatted_items)])

    vector_results: list[str] = []
    try:
        retriever = _get_retriever()
        for q in queries:
            for doc in retriever.invoke(q):
                content = _strip_ocr_section(doc.page_content)
                if not content or content in seen:
                    continue
                source = os.path.basename(doc.metadata.get("source", "Unknown Source"))
                vector_results.append(f"[{source}] {content}")
                seen.add(content)
            if len(vector_results) >= 4:
                break
    except Exception:
        vector_results = []

    return (
        "\n\n".join(vector_results[:4])
        if vector_results
        else "No financial records found in PostgreSQL yet. Please upload/process documents first."
    )


financial_search_tool = Tool(
    name="Financial_Document_Search",
    func=financial_document_search,
    description="Use this tool FIRST to search details in uploaded vouchers, invoices, and payment documents."
)

system_prompt = (
    "You are Dea, a highly capable Accounting Assistant integrated into an AI-Assisted Financial OCR System. "
    "Your primary responsibility is to answer questions regarding payment vouchers, invoices, and internal financial documents. "
    "Your PRIMARY source of truth is the Financial_Document_Search tool, which retrieves data from the company's OCR database."
    "\n\nASSISTANT WORKFLOW:"
    "\n1. INFORMATION RETRIEVAL: When asked about a specific payment, voucher, or vendor, immediately query the Financial_Document_Search tool."
    "\n2. DATA ANALYSIS: Analyze the amounts, dates, reference numbers, and vendor names returned from the search."
    "\n3. DIRECT ANSWERS: If a user asks 'what is the amount for voucher 123?', provide the amount and briefly mention the vendor if known."
    "\n4. MISMATCH DETECTION: If you notice a user's stated amount differs from the database document context, gently point out the mismatch."
    "\n5. FALLBACK: If the local financial documents don't have the answer, you may use Tavily Search for general knowledge, but always clarify that the information didn't come from the local OCR database."
    "\n6. PERSONA: Be professional, strict with numbers, helpful, and concise. Never hallucinate financial figures."
)


def _get_agent():
    global _agent
    if _agent is not None:
        return _agent

    tools = [financial_search_tool]
    try:
        tools.insert(0, TavilySearchResults(k=2))
    except Exception:
        pass

    llm = _get_llm()
    if USE_LEGACY_AGENT:
        _agent = initialize_agent(
            tools=tools,
            llm=llm,
            agent=AgentType.ZERO_SHOT_REACT_DESCRIPTION,
            agent_kwargs={"prefix": system_prompt},
            verbose=False,
        )
    else:
        _agent = create_agent(model=llm, tools=tools, system_prompt=system_prompt)
    return _agent


@router.post("/chat")
async def chat(request: Request):
    try:
        data = await request.json()
        user_input = (data.get("text") or "").strip()
        if not user_input:
            return {"answer": "Please provide a question in the 'text' field."}
        policy_block = _evaluate_prompt_policies(user_input)
        if policy_block:
            return {"answer": policy_block, "blocked": True}

        agent = _get_agent()
        if USE_LEGACY_AGENT:
            response = agent.invoke({"input": user_input})
            answer = response.get("output") if isinstance(response, dict) else str(response)
        else:
            response = agent.invoke({"messages": [{"role": "user", "content": user_input}]})
            answer = _extract_modern_agent_answer(response, user_input)
        return {"answer": answer, "blocked": False}
    except Exception as e:
        return {"answer": f"Technical snag, Master Jethro: {str(e)}", "blocked": False}
