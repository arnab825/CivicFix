-- CivicFix Next Phase: Multi-Organization & Government Command Centre Migration
-- Idempotent PostgreSQL / Supabase migration with Foreign Keys, Indexes & Row Level Security (RLS)

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY,
    name VARCHAR(160) NOT NULL UNIQUE,
    slug VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(32) NOT NULL UNIQUE,
    jurisdiction_type VARCHAR(64) NOT NULL DEFAULT 'municipality',
    contact_email VARCHAR(255),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wards (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    code VARCHAR(32) NOT NULL,
    center_lat DOUBLE PRECISION,
    center_lng DOUBLE PRECISION,
    radius_km DOUBLE PRECISION,
    boundary_geojson JSONB,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_ward_org_code UNIQUE (organization_id, code)
);
CREATE INDEX IF NOT EXISTS ix_wards_organization_id ON wards(organization_id);

CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    org_role VARCHAR(32) NOT NULL DEFAULT 'org_admin',
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_org_member_user UNIQUE (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS ix_org_members_org_id ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS ix_org_members_user_id ON organization_members(user_id);

-- Add nullable multi-org & citizen verification columns to existing tables
ALTER TABLE departments ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_departments_organization_id ON departments(organization_id);

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_profiles_organization_id ON profiles(organization_id);

ALTER TABLE issues ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS ward_id UUID REFERENCES wards(id) ON DELETE SET NULL;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS resolution_verification_status VARCHAR(32);
ALTER TABLE issues ADD COLUMN IF NOT EXISTS citizen_dispute_reason TEXT;
CREATE INDEX IF NOT EXISTS ix_issues_organization_id ON issues(organization_id);
CREATE INDEX IF NOT EXISTS ix_issues_ward_id ON issues(ward_id);
CREATE INDEX IF NOT EXISTS ix_issues_res_verif ON issues(resolution_verification_status);

ALTER TABLE sla_policies ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_sla_policies_organization_id ON sla_policies(organization_id);

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_audit_logs_organization_id ON audit_logs(organization_id);

CREATE TABLE IF NOT EXISTS department_coordinations (
    id UUID PRIMARY KEY,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    role_type VARCHAR(24) NOT NULL DEFAULT 'supporting',
    supervisor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    assigned_worker_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    task_description TEXT NOT NULL,
    deadline TIMESTAMPTZ,
    status VARCHAR(24) NOT NULL DEFAULT 'pending',
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_dept_coord_issue ON department_coordinations(issue_id);
CREATE INDEX IF NOT EXISTS ix_dept_coord_org ON department_coordinations(organization_id);

CREATE TABLE IF NOT EXISTS escalations (
    id UUID PRIMARY KEY,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    level VARCHAR(32) NOT NULL DEFAULT 'supervisor',
    reason TEXT NOT NULL,
    escalated_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    assigned_authority_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    action_taken TEXT,
    resolution_note TEXT,
    status VARCHAR(24) NOT NULL DEFAULT 'open',
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_escalations_issue ON escalations(issue_id);
CREATE INDEX IF NOT EXISTS ix_escalations_org ON escalations(organization_id);

CREATE TABLE IF NOT EXISTS ai_decision_logs (
    id UUID PRIMARY KEY,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    action_type VARCHAR(48) NOT NULL,
    recommended_category VARCHAR(100),
    recommended_priority VARCHAR(24),
    recommended_department_id UUID,
    recommended_worker_id UUID,
    confidence DOUBLE PRECISION,
    model_version VARCHAR(64) NOT NULL DEFAULT 'civicfix-ml-v1',
    human_decision VARCHAR(24) NOT NULL DEFAULT 'pending',
    reviewed_by UUID REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ix_ai_logs_issue ON ai_decision_logs(issue_id);
CREATE INDEX IF NOT EXISTS ix_ai_logs_org ON ai_decision_logs(organization_id);

-- Row Level Security (Supabase PostgreSQL Tenant Isolation)
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE department_coordinations ENABLE ROW LEVEL SECURITY;
ALTER TABLE escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_decision_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'wards' AND policyname = 'org_isolation_wards') THEN
        CREATE POLICY org_isolation_wards ON wards
            USING (
                organization_id IN (
                    SELECT om.organization_id FROM organization_members om
                    WHERE om.user_id = auth.uid() AND om.is_active = TRUE
                )
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'department_coordinations' AND policyname = 'org_isolation_coordinations') THEN
        CREATE POLICY org_isolation_coordinations ON department_coordinations
            USING (
                organization_id IN (
                    SELECT om.organization_id FROM organization_members om
                    WHERE om.user_id = auth.uid() AND om.is_active = TRUE
                )
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'escalations' AND policyname = 'org_isolation_escalations') THEN
        CREATE POLICY org_isolation_escalations ON escalations
            USING (
                organization_id IN (
                    SELECT om.organization_id FROM organization_members om
                    WHERE om.user_id = auth.uid() AND om.is_active = TRUE
                )
            );
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ai_decision_logs' AND policyname = 'org_isolation_ai_logs') THEN
        CREATE POLICY org_isolation_ai_logs ON ai_decision_logs
            USING (
                organization_id IN (
                    SELECT om.organization_id FROM organization_members om
                    WHERE om.user_id = auth.uid() AND om.is_active = TRUE
                )
            );
    END IF;
END $$;

-- Real-world operational backfill & legacy demo-domain cleanup (idempotent)
INSERT INTO organizations (id, name, slug, code, jurisdiction_type, contact_email, is_active)
VALUES (
    '00000000-0000-4000-8000-000000000001',
    'CivicFix Municipal Corporation',
    'civicfix-municipal-corp',
    'CMC-01',
    'municipality',
    'command@civicfix.gov.in',
    TRUE
)
ON CONFLICT (code) DO NOTHING;

UPDATE departments
SET organization_id = (SELECT id FROM organizations WHERE code = 'CMC-01' LIMIT 1)
WHERE organization_id IS NULL;

UPDATE departments
SET contact_email = REPLACE(contact_email, '@civicfix.demo', '@civicfix.gov.in')
WHERE contact_email LIKE '%@civicfix.demo';

UPDATE profiles
SET organization_id = (SELECT id FROM organizations WHERE code = 'CMC-01' LIMIT 1)
WHERE organization_id IS NULL;

UPDATE issues
SET organization_id = (SELECT id FROM organizations WHERE code = 'CMC-01' LIMIT 1)
WHERE organization_id IS NULL;

UPDATE sla_policies
SET organization_id = (SELECT id FROM organizations WHERE code = 'CMC-01' LIMIT 1)
WHERE organization_id IS NULL;

UPDATE audit_logs
SET organization_id = (SELECT id FROM organizations WHERE code = 'CMC-01' LIMIT 1)
WHERE organization_id IS NULL;

INSERT INTO organization_members (id, organization_id, user_id, org_role, is_active)
SELECT
    gen_random_uuid(),
    (SELECT id FROM organizations WHERE code = 'CMC-01' LIMIT 1),
    p.id,
    'org_admin',
    TRUE
FROM profiles p
WHERE p.role = 'administrator'
ON CONFLICT (organization_id, user_id) DO NOTHING;

-- Community reactions on public issues
CREATE TABLE IF NOT EXISTS issue_reactions (
    id UUID PRIMARY KEY,
    issue_id UUID NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    reaction_type VARCHAR(24) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_issue_user_reaction UNIQUE (issue_id, user_id, reaction_type)
);
CREATE INDEX IF NOT EXISTS ix_issue_reactions_issue_id ON issue_reactions(issue_id);
CREATE INDEX IF NOT EXISTS ix_issues_lat_lng ON issues(latitude, longitude);
CREATE INDEX IF NOT EXISTS ix_issues_created_at_desc ON issues(created_at DESC);
