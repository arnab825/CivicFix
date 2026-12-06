# CivicFix — Smart Public Issue Reporting & Resolution Platform

CivicFix is a full-stack civic technology platform enabling citizens to report public infrastructure issues, administrators to triage and assign work, and field workers to resolve and document repairs.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Zustand, Leaflet + OpenStreetMap, Recharts, Supabase Auth
- **Backend**: Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PyJWT, Scikit-learn (optional AI/ML)
- **Infrastructure**: Supabase (PostgreSQL, Auth, Google OAuth, Storage, Realtime), Vercel (Frontend), Render (Backend), Docker, GitHub Actions

## Local Development

### Quick Start (Backend + Frontend Together)

From the repository root (`CivicFix/`):

```bash
npm install
npm run dev
```

This runs both the FastAPI backend (`http://localhost:8000`) and Vite frontend (`http://localhost:5173`) concurrently (`Ctrl+C` stops both). You can also run `npm run dev:backend` or `npm run dev:frontend` individually.

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r requirements.txt
cp .env.example .env
python -m app.utils.seed # Seeds 40 sample issues, categories, departments & demo profiles
.\.venv\Scripts\python -m app.main
```

`app.main` reads `HOST` and `PORT` (defaulting to `127.0.0.1:8000` in development with `reload=True`, and `0.0.0.0:$PORT` with `reload=False` in production).

API Docs: `http://localhost:8000/docs`

### 2. Frontend (React + Vite)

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

## Testing

- **Backend**: `cd backend && python -m pytest app/tests/test_api.py -v`
- **Frontend**: `cd frontend && npm run build`

## Admin & Demo Accounts

- **Admin Credentials**:
  - **Email**: `admin@civicfix.demo`
  - **Password**: `Admin@123456`
- **Demo Mode**: Available on `/login` for **Citizen**, **Admin**, and **Worker** roles.
- **Admin Login**: Use the administrator email and password above on the **Staff Sign In** portal (shield icon on `/login`). To promote another user to administrator in Supabase PostgreSQL:
  ```sql
  UPDATE profiles SET role = 'administrator' WHERE email = 'your-admin-email@example.com';
  ```

## Project Structure

```text
CivicFix/
├── package.json                 # Root workspace scripts (dev, dev:backend, dev:frontend via concurrently)
├── backend/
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
        ├── lib/                 # Axios API client, Supabase cookie auth, Cloudinary helpers
        ├── store/               # Zustand auth store
        └── types/               # Shared TypeScript interfaces
```
