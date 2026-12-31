# 🏙️ CivicFix — Smart Public Issue Reporting & Resolution Platform

CivicFix is a full-stack civic technology platform enabling citizens to report public infrastructure issues, administrators to triage and assign work, and field workers to resolve and document repairs.

![CivicFix Workflow](docs/images/civicfix-workflow.jpg)

> 📚 **Documentation:** [SRS](docs/SRS.md) · [TRD](docs/TRD.md) · [UML Diagrams](docs/UML_DIAGRAMS.md) · [DFD Level 0–4](docs/DFD_DIAGRAMS.md) · [Hugging Face Setup](docs/HUGGINGFACE_SETUP.md) · [Multilingual NLP & TTS](docs/MULTILINGUAL_NLP.md) · [Architecture & Security](ARCHITECTURE_AND_SECURITY.md)

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Zustand, Leaflet + OpenStreetMap, Recharts, Supabase Auth
- **Backend**: Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PyJWT, Hugging Face (`transformers`, `sentence-transformers`, `torch`), Scikit-learn, Gemini (optional)
- **Infrastructure**: Supabase (PostgreSQL, Auth, Google OAuth, Storage, Realtime), Vercel (Frontend), Render (Backend), Docker, GitHub Actions

## 💻 Local Development

### ⚡ Quick Start (Backend + Frontend Together)

From the repository root (`CivicFix/`):

```bash
npm install
npm run dev
```

This runs both the FastAPI backend (`http://localhost:8000`) and Vite frontend (`http://localhost:5173`) concurrently (`Ctrl+C` stops both). You can also run `npm run dev:backend` or `npm run dev:frontend` individually.

| Service | Port | Local URL | Notes |
| --- | --- | --- | --- |
| **Frontend (Vite)** | `5173` | `http://localhost:5173` | `VITE_API_URL` targets `http://localhost:8000/api/v1` |
| **Backend (FastAPI)** | `8000` | `http://localhost:8000` | API at `/api/v1`, Docs at `/docs`, Health at `/health` |
| **CORS Allowed Origins** | `5173`, `3000` | `CORS_ORIGINS` | Configured in `backend/.env` |

### 🐍 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r requirements.txt
cp .env.example .env
python -m app.utils.seed # Seeds 40 sample issues, categories, departments & demo profiles
.\.venv\Scripts\python -u -m app.main
```

`app.main` reads `HOST`, `PORT`, and `PUBLIC_URL` (defaulting to `http://localhost:8000` in development with `reload=True`, and `0.0.0.0:$PORT` with `reload=False` in production), runs a startup DB connectivity check, and logs HTTP requests/errors with response times.

- **Service Info**: `http://localhost:8000/`
- **Health Check**: `http://localhost:8000/health` (verifies database connectivity; returns `200` or `503`)
- **API Docs**: `http://localhost:8000/docs`

### ⚛️ 2. Frontend (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

App URL: `http://localhost:5173`

## Portals & Key Workflows

- **Authentication & Portal Isolation**: Email/password and Google OAuth sign-in across **Citizen**, **Worker**, and **Admin** portals with backend role verification (`/auth/verify-portal`) and immediate role-based routing.
- **Citizen Portal**: Compact KPI-filtered dashboard, issue reporting, and 2-column **Track Status** view (report queue + resolution timeline, 6-stage progress stepper, before/after evidence, and resolution confirmation/dispute).
- **Field Worker Portal**: Side-by-side assignment queue and live site map, per-task status transitions, completion evidence upload, and interdepartmental coordination tasks.
- **Administrator & Command Centre**: Unified **Triage Queue** (`/admin`) and **Command Centre** (`/government/dashboard`) with search, severity filtering, clickable KPI filters, AI auto-triage & dispatch recommendations, and per-row action states.
- **Profile & Security**: 2-column profile management across all portals (Cloudinary avatar upload, E.164 phone validation, direct password update or 6-digit email OTP recovery, and session status).
- **Multilingual AI, Hugging Face & Gemini**: Supports **English**, **Bengali**, and **Hindi** (plus Banglish/Hinglish) using local Hugging Face models (`IndicBERTv2` classifier, `paraphrase-multilingual-MiniLM-L12-v2` semantic embeddings, `OPUS-MT` translation), optional Gemini (`draft-text`, `recommend-assignment`, conversational chatbot), spam/abuse screening, and deterministic fallbacks. See [docs/MULTILINGUAL_NLP.md](docs/MULTILINGUAL_NLP.md).

## Testing

- **Backend**: `cd backend && python -m pytest app/tests/test_api.py -v`
- **Frontend**: `cd frontend && npm run build`

## Access & Security

- **Role Isolation**: Citizen, Field Worker, and Administrator portals enforce strict 1-account = 1-role verification on the backend (`/auth/verify-portal`).
- **Database Protection**: Run [002_profiles_rls_role_protection.sql](backend/migrations/002_profiles_rls_role_protection.sql) and [003_supabase_linter_security_perf_fixes.sql](backend/migrations/003_supabase_linter_security_perf_fixes.sql) in Supabase PostgreSQL to enable Row Level Security on `profiles` / org tables, block client-side privilege escalation (`role`, `is_active`, `organization_id`), harden trigger `search_path`, and add covering foreign-key indexes.
- **Leaked Password Protection**: Signup and password-update flows check passwords against the HaveIBeenPwned k-anonymity Range API (`frontend/src/lib/passwordSecurity.ts`), sending only the first 5 characters of the SHA-1 hash.
- **Staff Provisioning**: Administrator accounts are provisioned out-of-band by an authorized database owner; never commit staff credentials or SQL promotion commands to the repository.

## Project Structure

```text
CivicFix/
├── package.json                 # Root workspace scripts (dev, dev:backend, dev:frontend via concurrently)
├── backend/
│   ├── migrations/              # PostgreSQL/Supabase RLS, role protection & performance migrations
│   └── app/
│       ├── api/v1/              # FastAPI routers (auth, users, issues, assignments, departments, analytics, notifications, ml, government)
│       ├── core/                # Config, SQLAlchemy database, Supabase JWT & RBAC security
│       ├── models/              # ORM models (user, issue, operations, mixins)
│       ├── schemas/             # Pydantic request/response schemas
│       ├── services/            # Business logic (issue lifecycle, notifications, audit, email)
│       ├── tests/               # Pytest integration suite
│       ├── main.py              # FastAPI app & env-aware uvicorn entrypoint
│       └── utils/seed.py        # Initial categories, departments & demo data seeder
└── frontend/
    └── src/
        ├── components/          # Reusable UI (collapsible AppLayout, map, issues timeline, badges, skeletons)
        ├── features/
        │   ├── admin/pages/     # Admin Triage, Operations Map, SLA, Users, Departments, Audit Logs
        │   ├── citizen/pages/   # Citizen Dashboard, Report Issue, Track Status
        │   ├── government/pages/# Command Centre, Wards, Dept Coordination, Workforce, SLA, AI Governance, Reports
        │   ├── worker/pages/    # Worker Assignments, Route & Site Map, Task Detail, History
        │   ├── public/          # Marketing pages, navbar, footer, public layout
        │   ├── analytics/       # Role-scoped analytics (Worker & Admin)
        │   ├── auth/            # Split-card Portal Login / Signup
        │   ├── issues/          # Public Issue Explorer & Detail view
        │   ├── notifications/   # Unified Notification Inbox
        │   └── profile/         # Account, E.164 phone, Avatar, Session & Password/OTP settings
        ├── hooks/               # Realtime presence & issue subscription hooks
        ├── lib/                 # Axios API client, Supabase cookie auth, Cloudinary & HIBP password security helpers
        ├── store/               # Zustand auth store
        └── types/               # Shared TypeScript interfaces
```
