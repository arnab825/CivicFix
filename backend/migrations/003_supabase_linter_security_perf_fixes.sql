-- ============================================================================
-- Migration 003: Supabase Database Linter Security & Performance Fixes
-- Idempotent: safe to run multiple times in Supabase SQL Editor.
-- Fixes:
--   1. function_search_path_mutable + anon/authenticated_security_definer_function_executable
--   2. auth_rls_initplan on profiles, wards, department_coordinations, escalations, ai_decision_logs
--   3. rls_enabled_no_policy on organization_members and organizations
--   4. unindexed_foreign_keys (17 covering indexes)
-- ============================================================================

-- 1. Harden trigger function: SECURITY INVOKER + fixed search_path + revoke API execution
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    jwt_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
BEGIN
    IF jwt_role IN ('anon', 'authenticated') THEN
        IF TG_OP = 'INSERT' THEN
            IF NEW.role = 'administrator' THEN
                RAISE EXCEPTION 'Insufficient privilege to assign administrator role'
                    USING ERRCODE = '42501';
            END IF;
            IF NEW.role = 'field_worker' THEN
                NEW.is_active := false;
            END IF;
        ELSIF TG_OP = 'UPDATE' THEN
            IF NEW.role IS DISTINCT FROM OLD.role
               OR NEW.is_active IS DISTINCT FROM OLD.is_active
               OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
                RAISE EXCEPTION 'Insufficient privilege to modify role, activation status, or organization'
                    USING ERRCODE = '42501';
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;

-- 2. Fix auth_rls_initplan by wrapping auth.uid() in (select auth.uid())
--    and add missing RLS policies for organization_members & organizations.

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
    FOR SELECT
    TO authenticated
    USING (id = (select auth.uid()));

DROP POLICY IF EXISTS profiles_update_own_safe ON public.profiles;
CREATE POLICY profiles_update_own_safe ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (id = (select auth.uid()))
    WITH CHECK (id = (select auth.uid()));

DROP POLICY IF EXISTS org_members_select_own ON public.organization_members;
CREATE POLICY org_members_select_own ON public.organization_members
    FOR SELECT
    TO authenticated
    USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS org_select_member ON public.organizations;
CREATE POLICY org_select_member ON public.organizations
    FOR SELECT
    TO authenticated
    USING (
        id IN (
            SELECT om.organization_id
            FROM public.organization_members om
            WHERE om.user_id = (select auth.uid()) AND om.is_active = TRUE
        )
    );

DROP POLICY IF EXISTS org_isolation_wards ON public.wards;
CREATE POLICY org_isolation_wards ON public.wards
    TO authenticated
    USING (
        organization_id IN (
            SELECT om.organization_id
            FROM public.organization_members om
            WHERE om.user_id = (select auth.uid()) AND om.is_active = TRUE
        )
    );

DROP POLICY IF EXISTS org_isolation_coordinations ON public.department_coordinations;
CREATE POLICY org_isolation_coordinations ON public.department_coordinations
    TO authenticated
    USING (
        organization_id IN (
            SELECT om.organization_id
            FROM public.organization_members om
            WHERE om.user_id = (select auth.uid()) AND om.is_active = TRUE
        )
    );

DROP POLICY IF EXISTS org_isolation_escalations ON public.escalations;
CREATE POLICY org_isolation_escalations ON public.escalations
    TO authenticated
    USING (
        organization_id IN (
            SELECT om.organization_id
            FROM public.organization_members om
            WHERE om.user_id = (select auth.uid()) AND om.is_active = TRUE
        )
    );

DROP POLICY IF EXISTS org_isolation_ai_logs ON public.ai_decision_logs;
CREATE POLICY org_isolation_ai_logs ON public.ai_decision_logs
    TO authenticated
    USING (
        organization_id IN (
            SELECT om.organization_id
            FROM public.organization_members om
            WHERE om.user_id = (select auth.uid()) AND om.is_active = TRUE
        )
    );

-- 3. Add covering indexes for all 17 unindexed foreign keys
CREATE INDEX IF NOT EXISTS ix_ai_decision_logs_reviewed_by
    ON public.ai_decision_logs (reviewed_by);

CREATE INDEX IF NOT EXISTS ix_assignments_assigned_by
    ON public.assignments (assigned_by);

CREATE INDEX IF NOT EXISTS ix_department_coordinations_assigned_worker_id
    ON public.department_coordinations (assigned_worker_id);

CREATE INDEX IF NOT EXISTS ix_department_coordinations_department_id
    ON public.department_coordinations (department_id);

CREATE INDEX IF NOT EXISTS ix_department_coordinations_supervisor_id
    ON public.department_coordinations (supervisor_id);

CREATE INDEX IF NOT EXISTS ix_escalations_assigned_authority_id
    ON public.escalations (assigned_authority_id);

CREATE INDEX IF NOT EXISTS ix_escalations_escalated_by
    ON public.escalations (escalated_by);

CREATE INDEX IF NOT EXISTS ix_feedback_user_id
    ON public.feedback (user_id);

CREATE INDEX IF NOT EXISTS ix_issue_comments_author_id
    ON public.issue_comments (author_id);

CREATE INDEX IF NOT EXISTS ix_issue_images_uploaded_by
    ON public.issue_images (uploaded_by);

CREATE INDEX IF NOT EXISTS ix_issue_reactions_user_id
    ON public.issue_reactions (user_id);

CREATE INDEX IF NOT EXISTS ix_issue_status_history_changed_by
    ON public.issue_status_history (changed_by);

CREATE INDEX IF NOT EXISTS ix_notifications_issue_id
    ON public.notifications (issue_id);

CREATE INDEX IF NOT EXISTS ix_organization_members_department_id
    ON public.organization_members (department_id);

CREATE INDEX IF NOT EXISTS ix_profiles_department_id
    ON public.profiles (department_id);

CREATE INDEX IF NOT EXISTS ix_sla_policies_category_id
    ON public.sla_policies (category_id);

CREATE INDEX IF NOT EXISTS ix_sla_policies_department_id
    ON public.sla_policies (department_id);
