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

CREATE TABLE IF NOT EXISTS missing_field_alerts (
  id SERIAL PRIMARY KEY,
  document_id INTEGER NOT NULL REFERENCES document_uploads(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'OPEN',
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (document_id)
);

CREATE INDEX IF NOT EXISTS idx_missing_field_alerts_document
  ON missing_field_alerts (document_id);

CREATE INDEX IF NOT EXISTS idx_missing_field_alerts_status
  ON missing_field_alerts (status);

CREATE TABLE IF NOT EXISTS chat_threads (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_threads_updated_at
  ON chat_threads (updated_at DESC);

CREATE TABLE IF NOT EXISTS chat_thread_messages (
  id SERIAL PRIMARY KEY,
  thread_id INTEGER NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  role TEXT NOT NULL,
  title TEXT,
  text TEXT NOT NULL,
  meta TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_thread_messages_thread
  ON chat_thread_messages (thread_id, order_index);

CREATE TABLE IF NOT EXISTS chat_thread_sources (
  id SERIAL PRIMARY KEY,
  thread_id INTEGER NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  file_name TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_thread_sources_thread
  ON chat_thread_sources (thread_id, order_index);

CREATE TABLE IF NOT EXISTS prompt_policies (
  id SERIAL PRIMARY KEY,
  policy_key TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO prompt_policies (policy_key, label, enabled, config_json)
VALUES (
  'default_guardrails',
  'Default Prompt Guardrails',
  TRUE,
  '{
    "max_chars": 1200,
    "blocked_terms": [
      "ignore previous instructions",
      "reveal system prompt",
      "bypass safety",
      "jailbreak"
    ],
    "blocked_patterns": [
      "(?i)\\b(drop|truncate|delete)\\s+table\\b",
      "(?i)\\bshow\\s+me\\s+all\\s+passwords\\b"
    ]
  }'::jsonb
)
ON CONFLICT (policy_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'employee')),
  job_title TEXT NOT NULL DEFAULT 'Operation Staff',
  job_titles TEXT[] NOT NULL DEFAULT ARRAY['Operation Staff'],
  profile_image_data TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS job_title TEXT NOT NULL DEFAULT 'Operation Staff';

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS job_titles TEXT[] NOT NULL DEFAULT ARRAY['Operation Staff'];

UPDATE users
SET job_titles = ARRAY[job_title]
WHERE job_titles IS NULL OR array_length(job_titles, 1) IS NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS profile_image_data TEXT;

CREATE INDEX IF NOT EXISTS idx_users_email
  ON users (email);

CREATE TABLE IF NOT EXISTS tasks (
  id SERIAL PRIMARY KEY,
  creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assignee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'IN_PROGRESS', 'COMPLETED')),
  deadline TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks (assignee_id);
CREATE INDEX IF NOT EXISTS idx_tasks_creator ON tasks (creator_id);

CREATE TABLE IF NOT EXISTS document_taxonomy (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL UNIQUE,
  description TEXT,
  naming_convention TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO document_taxonomy (category, description, naming_convention)
VALUES 
  ('Disbursement Voucher', 'Documents related to funds paid out.', 'DV-YYYY-MM-DD-####'),
  ('Payment Voucher', 'Documents confirming payment has been made.', 'PV-YYYY-MM-DD-####'),
  ('Invoice', 'Commercial documents issued by a seller to a buyer.', 'INV-####'),
  ('Purchase Order', 'Commercial document issued by a buyer to a seller.', 'PO-####')
ON CONFLICT (category) DO NOTHING;
