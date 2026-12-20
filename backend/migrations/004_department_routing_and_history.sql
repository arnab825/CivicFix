-- Migration 004: Department Routing Rules, Issue Routing History, and Public Directory Metadata

ALTER TABLE public.departments
    ADD COLUMN IF NOT EXISTS responsibilities JSONB,
    ADD COLUMN IF NOT EXISTS coverage_notes TEXT;

CREATE TABLE IF NOT EXISTS public.department_routing_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
    category_id UUID NOT NULL REFERENCES public.issue_categories(id) ON DELETE CASCADE,
    ward_id UUID REFERENCES public.wards(id) ON DELETE SET NULL,
    primary_department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
    supporting_department_ids JSONB,
    keywords JSONB,
    priority INTEGER NOT NULL DEFAULT 10,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_dept_routing_rules_cat_active
    ON public.department_routing_rules (category_id, is_active, priority);

CREATE TABLE IF NOT EXISTS public.issue_routing_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
    from_department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    to_department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
    routing_mode VARCHAR(32) NOT NULL DEFAULT 'auto_rule',
    rule_id UUID REFERENCES public.department_routing_rules(id) ON DELETE SET NULL,
    actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reason TEXT,
    confidence DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_issue_routing_history_issue
    ON public.issue_routing_history (issue_id, created_at);

ALTER TABLE public.department_routing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_routing_history ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'department_routing_rules' AND policyname = 'routing_rules_read_all'
    ) THEN
        CREATE POLICY routing_rules_read_all ON public.department_routing_rules
            FOR SELECT USING (true);
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'issue_routing_history' AND policyname = 'routing_history_auth_read'
    ) THEN
        CREATE POLICY routing_history_auth_read ON public.issue_routing_history
            FOR SELECT TO authenticated USING (true);
    END IF;
END $$;
