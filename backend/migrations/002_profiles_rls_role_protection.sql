-- ============================================================================
-- Migration 002: Profiles RLS & Privilege Escalation Protection
-- Prevents any client using Supabase anon/authenticated JWTs from promoting
-- their own role, activating pending worker accounts, or switching orgs.
-- ============================================================================

-- 1. Enable Row Level Security on profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Allow users to view their own profile; service_role/postgres bypasses RLS
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'profiles' AND policyname = 'profiles_select_own'
    ) THEN
        CREATE POLICY profiles_select_own ON profiles
            FOR SELECT
            USING (id = (select auth.uid()));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE tablename = 'profiles' AND policyname = 'profiles_update_own_safe'
    ) THEN
        CREATE POLICY profiles_update_own_safe ON profiles
            FOR UPDATE
            USING (id = (select auth.uid()))
            WITH CHECK (id = (select auth.uid()));
    END IF;
END $$;

-- 2. Revoke direct column-level privilege-sensitive updates from client roles
REVOKE UPDATE (role, is_active, organization_id) ON profiles FROM anon, authenticated;

-- 3. Trigger defense-in-depth: block role / is_active / organization_id tampering
--    from any PostgREST/Supabase client JWT (anon or authenticated).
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

DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
    BEFORE INSERT OR UPDATE ON profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

REVOKE ALL ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;
