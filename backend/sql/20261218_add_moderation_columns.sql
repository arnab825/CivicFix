-- Additive, backward-compatible migration for Spam & Abuse Moderation fields on public.issues
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS moderation_status VARCHAR(24) NOT NULL DEFAULT 'clean',
  ADD COLUMN IF NOT EXISTS moderation_reason VARCHAR(300),
  ADD COLUMN IF NOT EXISTS moderation_confidence DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS moderation_flags TEXT,
  ADD COLUMN IF NOT EXISTS moderation_model_version VARCHAR(128),
  ADD COLUMN IF NOT EXISTS moderation_reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS moderation_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS moderation_notes TEXT;
