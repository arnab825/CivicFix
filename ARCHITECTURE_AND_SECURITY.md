# CivicFix — Architecture, Tech Stack & Security Documentation

This document provides the complete technical stack, software engineering diagrams, and security controls implemented in **CivicFix**.

---

## 1. Tech Stack

| Layer | Technologies & Libraries |
| --- | --- |
| **Frontend** | React 19 (`19.3.1`), TypeScript, Vite 8 (`8.4.0`), Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, TanStack Query v5, Zustand v5, React Hook Form + Zod v4, Axios, Leaflet + React-Leaflet, Recharts, Framer Motion, Sonner, Lucide React |
| **Backend** | Python 3.12+, FastAPI (`0.115.6`), Uvicorn (`0.34.0`), Pydantic v2 (`2.10.4`), Pydantic Settings, SQLAlchemy 2.0 (`2.0.36`), Alembic (`1.14.0`), Psycopg 3 (`3.2.3`), PyJWT (`2.10.1`) + Cryptography, HTTPX, Scikit-learn (`1.6.1`), Phonenumbers |
| **Database & Auth** | Supabase PostgreSQL (17.x, Row Level Security + Triggers), Supabase Auth (Email/Password, Google OAuth, OTP Recovery, JWKS ES256/RS256 & HS256 JWTs), Supabase Realtime (`postgres_changes` + Presence), SQLite (local pytest) |
| **External Services** | Cloudinary (issue & avatar image storage), HaveIBeenPwned Pwned Passwords Range API (k-anonymity), OpenStreetMap / Leaflet tiles, Optional SMTP & Gemini AI |
| **Tooling & Testing** | Root `concurrently` workspace (`npm run dev`), Pytest + Pytest-Asyncio, Vitest + Testing Library, Oxlint, Docker |

---

## 2. Software Engineering Diagrams

### 2.1 High-Level System Architecture

```mermaid
flowchart LR
    U["Citizen / Worker / Admin Browser<br/>React 19 + Vite 8 (:5173)"]

    subgraph External["Identity, Media & Security Services"]
        SA["Supabase Auth<br/>Email, Google OAuth, JWKS"]
        SR["Supabase Realtime<br/>Issues & Presence"]
        HIBP["HaveIBeenPwned API<br/>SHA-1 5-char k-Anonymity"]
        CL["Cloudinary<br/>Image & Avatar CDN"]
    end

    subgraph Backend["FastAPI Backend (:8000)"]
        RL["Sliding-Window Rate Limiter<br/>& Request Logger"]
        JWT["JWT & RBAC Guard<br/>verify-portal & get_current_user"]
        API["REST Routers (/api/v1/*)<br/>Issues, Gov, ML, Auth, Users"]
        ORM["SQLAlchemy 2.0 ORM"]
    end

    DB[("Supabase PostgreSQL (:5432)<br/>RLS Policies + Escalation Trigger")]

    U -->|Signup / Password Check| HIBP
    U -->|Sign In / OAuth| SA
    U -->|Realtime Channels| SR
    U -->|REST + Bearer JWT| RL
    RL --> JWT --> API --> ORM --> DB
    API -->|Upload Images| CL
```

### 2.2 Authentication & Portal Isolation Sequence

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant UI as LoginPage / App.tsx
    participant HIBP as HIBP Range API
    participant Supa as Supabase Auth
    participant API as FastAPI (/api/v1/auth)
    participant Store as Zustand authStore

    alt Sign Up / Password Update
        User->>UI: Enter email & password
        UI->>HIBP: GET /range/{sha1_prefix_5}
        HIBP-->>UI: Matching hash suffixes
        Note over UI: Rejects breached passwords locally
    end

    User->>UI: Select Portal (Citizen / Worker / Admin) & Sign In
    UI->>Store: setAuthInProgress(true)
    UI->>Supa: signInWithPassword() or signInWithOAuth()
    Supa-->>UI: Session + JWT (sub, email, aud=authenticated)
    UI->>API: POST /auth/verify-portal { expected_role }
    API-->>UI: 200 ProfileOut (or 403 Portal Mismatch)
    alt Portal Verified
        UI->>Store: setProfile(verifiedProfile)
        UI-->>User: Immediate SPA redirect (/dashboard, /worker, or /admin)
    else Portal Mismatch
        UI->>Store: signOut()
        UI-->>User: Inline error + portal switch hint
    end
    UI->>Store: setAuthInProgress(false)
```

### 2.3 Issue Lifecycle & Verification State Machine

```mermaid
stateDiagram-v2
    [*] --> submitted: Citizen submits issue
    submitted --> under_review: Admin / AI triage
    submitted --> verified: Admin verifies
    submitted --> rejected: Invalid / spam
    under_review --> verified: Admin verifies
    under_review --> rejected: Invalid / spam

    verified --> assigned: Admin dispatches department & worker
    assigned --> in_progress: Worker accepts & starts
    in_progress --> resolved: Worker uploads after-photo & resolves

    resolved --> closed: Citizen confirms resolution or Admin closes
    resolved --> in_progress: Citizen disputes resolution (escalated)

    rejected --> [*]
    closed --> [*]
```

### 2.4 Core Database Entity-Relationship Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ WARDS : contains
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    ORGANIZATIONS ||--o{ DEPARTMENTS : manages
    ORGANIZATIONS ||--o{ ISSUES : scopes

    PROFILES ||--o{ ORGANIZATION_MEMBERS : belongs_to
    PROFILES ||--o{ ISSUES : reports
    PROFILES ||--o{ ASSIGNMENTS : assigned_to
    PROFILES ||--o{ NOTIFICATIONS : receives

    DEPARTMENTS ||--o{ ISSUES : handles
    DEPARTMENTS ||--o{ DEPARTMENT_COORDINATIONS : coordinates
    WARDS ||--o{ ISSUES : locates

    ISSUES ||--o{ ASSIGNMENTS : tracks
    ISSUES ||--o{ DEPARTMENT_COORDINATIONS : requires
    ISSUES ||--o{ ESCALATIONS : triggers
    ISSUES ||--o{ ISSUE_IMAGES : attaches
    ISSUES ||--o{ ISSUE_STATUS_HISTORY : logs
    ISSUES ||--o{ AI_DECISION_LOGS : audits
```

---

## 3. Security Controls Implemented

### 3.1 Authentication, Portal Isolation & Session Hygiene
- **Strict 1-Account = 1-Role Portal Enforcement**: `POST /api/v1/auth/verify-portal` validates that the authenticated profile's role matches the selected portal (`citizen`, `field_worker`, `administrator`) before granting access.
- **Worker Approval Gate**: Field worker signups default to `is_active = false`; `get_current_user` blocks inactive accounts (`403`) until an administrator approves them.
- **JWT Verification**: Backend `decode_supabase_jwt()` verifies Supabase-issued tokens via JWKS (`ES256`/`RS256`) or `HS256` with `audience="authenticated"`.
- **Client Session Hardening**: Cookie-backed Supabase session storage with a 7-day sliding inactivity expiration and an `authInProgress` lock to prevent race conditions during OAuth/email login.
- **Leaked Password Protection (Free-Tier Alternative)**: [passwordSecurity.ts](frontend/src/lib/passwordSecurity.ts) checks passwords against HaveIBeenPwned's k-anonymity Range API on signup, direct password change, and OTP reset, sending only the first 5 characters of the SHA-1 hash.

### 3.2 Supabase PostgreSQL & Row Level Security (RLS)
- **Migration 001 ([001_multi_org_gov_command.sql](backend/migrations/001_multi_org_gov_command.sql))**: Enables RLS on `organizations`, `wards`, `organization_members`, `department_coordinations`, `escalations`, and `ai_decision_logs` with organization-membership isolation policies.
- **Migration 002 ([002_profiles_rls_role_protection.sql](backend/migrations/002_profiles_rls_role_protection.sql))**:
  - Enables RLS on `profiles` (`profiles_select_own`, `profiles_update_own_safe`).
  - Revokes column-level `UPDATE (role, is_active, organization_id)` from `anon` and `authenticated`.
  - Adds `trg_prevent_profile_privilege_escalation` (`BEFORE INSERT OR UPDATE`) to block `anon`/`authenticated` JWTs from self-promoting to `administrator`, self-activating `field_worker` accounts, or changing `organization_id`.
- **Migration 003 ([003_supabase_linter_security_perf_fixes.sql](backend/migrations/003_supabase_linter_security_perf_fixes.sql))**:
  - Hardens `prevent_profile_privilege_escalation()` with `SECURITY INVOKER`, fixed `SET search_path = public, pg_temp`, and `REVOKE ALL ... FROM PUBLIC, anon, authenticated`.
  - Adds `org_members_select_own` and `org_select_member` policies.
  - Scopes all policies to `TO authenticated` and wraps `auth.uid()` in `(select auth.uid())` to resolve `auth_rls_initplan`.
  - Adds 17 covering foreign-key indexes across `ai_decision_logs`, `assignments`, `department_coordinations`, `escalations`, `feedback`, `issue_comments`, `issue_images`, `issue_reactions`, `issue_status_history`, `notifications`, `organization_members`, `profiles`, and `sla_policies`.

### 3.3 API Rate Limiting, Health & Secret Hygiene
- **Sliding-Window Rate Limiter ([rate_limit.py](backend/app/core/rate_limit.py))**: Per-IP, memory-bounded (`max_buckets=10,000`) middleware with `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `429` + `Retry-After`:
  - `auth` (`/api/v1/auth/verify-portal`, `/request-worker-role`, `/avatar`): **60 req / 60s**
  - `compute` (`/api/v1/ml/*`, `/upload`): **60 req / 60s**
  - `write` (`POST`/`PUT`/`PATCH`/`DELETE` on `/api/*`): **120 req / 60s**
  - `read` (`GET` on `/api/*`): **600 req / 60s**
- **Health & Observability**: `GET /health` verifies live database connectivity (`SELECT 1`, returning `200` or `503`), and startup logs omit all DB/API credentials.
- **Documentation Hygiene**: Removed hardcoded staff credentials and SQL role-promotion snippets from `README.md`.
