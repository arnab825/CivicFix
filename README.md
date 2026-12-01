# CivicFix — Smart Public Issue Reporting & Resolution Platform

CivicFix is a full-stack civic technology platform enabling citizens to report public infrastructure issues, administrators to triage and assign work, and field workers to resolve and document repairs.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, TanStack Query, Zustand, Leaflet + OpenStreetMap, Recharts, Supabase Auth
- **Backend**: Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, PyJWT, Scikit-learn (optional AI/ML)
- **Infrastructure**: Supabase (PostgreSQL, Auth, Google OAuth, Storage, Realtime), Vercel (Frontend), Render (Backend), Docker, GitHub Actions

## Local Development

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r requirements.txt
cp .env.example .env
python -m app.utils.seed # Seeds 40 sample issues, categories, departments & demo profiles
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

API Docs: `http://localhost:8000/docs`

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

App URL: `http://localhost:5173`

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
├── backend/
│   └── app/
│       ├── api/v1/              # FastAPI routers (auth, users, issues, assignments, departments, analytics, notifications, ml)
│       ├── core/                # Config, SQLAlchemy database, Supabase JWT & RBAC security
│       ├── models/              # ORM models (user, issue, operations, mixins)
│       ├── schemas/             # Pydantic request/response schemas
│       ├── services/            # Business logic (issue lifecycle, notifications, audit, email)
│       ├── tests/               # Pytest integration suite
│       └── utils/seed.py        # Initial categories, departments & demo data seeder
└── frontend/
    └── src/
        ├── components/          # Reusable UI (layout, map, issues timeline, badges, skeletons)
        ├── features/
        │   ├── admin/pages/     # Admin Triage, Operations Map, SLA, Users, Departments, Audit Logs
        │   ├── citizen/pages/   # Citizen Dashboard, Report Issue, Track Status
        │   ├── worker/pages/    # Worker Assignments, Route & Site Map, Task Detail, History
        │   ├── public/          # Marketing pages, navbar, footer, public layout
        │   ├── analytics/       # Role-scoped analytics (Worker & Admin)
        │   ├── auth/            # Split-card Portal Login / Signup
        │   ├── issues/          # Public Issue Explorer & Detail view
        │   ├── notifications/   # Unified Notification Inbox
        │   └── profile/         # Account, E.164 phone, Avatar & Password/OTP settings
        ├── hooks/               # Realtime presence & issue subscription hooks
        ├── lib/                 # Axios API client, Supabase cookie auth, Cloudinary helpers
        ├── store/               # Zustand auth store
        └── types/               # Shared TypeScript interfaces
```
