-- Additive, backward-compatible migration for Multilingual NLP enrichment on public.issues
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(16) DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS detected_language VARCHAR(16),
  ADD COLUMN IF NOT EXISTS language_confidence DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS is_code_switched BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS translated_title VARCHAR(300),
  ADD COLUMN IF NOT EXISTS translated_description TEXT,
  ADD COLUMN IF NOT EXISTS predicted_category_slug VARCHAR(100),
  ADD COLUMN IF NOT EXISTS classification_confidence DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS nlp_status VARCHAR(24) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS nlp_model_version VARCHAR(128),
  ADD COLUMN IF NOT EXISTS embedding_vector TEXT;
