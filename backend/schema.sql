CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS document_uploads (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  content_type TEXT,
  size INTEGER,
  folder TEXT,
  file_bytes BYTEA NOT NULL,
  ocr_text TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_document_uploads_folder
  ON document_uploads (folder);

CREATE INDEX IF NOT EXISTS idx_document_uploads_filename
  ON document_uploads (filename);

CREATE TABLE IF NOT EXISTS extracted_fields (
  id SERIAL PRIMARY KEY,
  document_id INTEGER REFERENCES document_uploads(id) ON DELETE CASCADE,
  field_name TEXT NOT NULL,
  extracted_value TEXT,
  corrected_value TEXT,
  confidence NUMERIC,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_extracted_fields_document
  ON extracted_fields (document_id);

CREATE TABLE IF NOT EXISTS mismatch_checks (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES document_uploads(id) ON DELETE CASCADE,
  comparison_document_id INTEGER REFERENCES document_uploads(id) ON DELETE SET NULL,
  record_label TEXT NOT NULL,
  flag_type TEXT NOT NULL,
  context_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  amount_text TEXT,
  amount_value NUMERIC,
  expected_amount_text TEXT,
  expected_amount_value NUMERIC,
  variance_text TEXT,
  variance_value NUMERIC,
  confidence NUMERIC,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (document_id)
);

CREATE INDEX IF NOT EXISTS idx_mismatch_checks_document
  ON mismatch_checks (document_id);

CREATE INDEX IF NOT EXISTS idx_mismatch_checks_status
  ON mismatch_checks (status);
