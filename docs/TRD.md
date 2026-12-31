# 🧱 Technical Requirements Document (TRD) — CivicFix

## 1. 🛠️ System Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, Zustand, Lucide Icons, Recharts, Leaflet / OpenStreetMap |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy, Alembic, Pydantic v2, Uvicorn |
| **Database & Auth** | PostgreSQL (Supabase), Supabase Auth (JWT + OAuth/OTP) |
| **Media Storage** | Cloudinary (issue report, before, and after photos) |
| **AI & NLP** | Google Gemini API (conversational intelligence), Hugging Face (`civicfix-classifier`, `xlm-roberta` language detection, `opus-mt` translation, `MiniLM` embeddings), `faster-whisper` (local STT), local TTS |

---

## 2. 🚀 Architecture & Split Deployment

To run 100% on free-tier infrastructure without sacrificing the fine-tuned PyTorch classifier:
1. **Frontend (Vercel):** Static SPA built with `tsc -b && vite build`.
2. **Backend API (Render Free — 512 MB RAM):** Lightweight FastAPI service (`requirements-render.txt`, no PyTorch) handling auth, PostgreSQL CRUD, routing, SLA, SMTP email, and Gemini calls.
3. **ML Classifier Service (Hugging Face Spaces — 16 GB RAM Free):** Gradio Space hosting `arnab825/civicfix-classifier`, called by Render over HTTPS when `HF_MODE` is set to the Space URL.

---

## 3. 🐍 Key Backend Modules (`backend/app/`)
- `api/v1/issues.py` — Issue CRUD, status transitions, feedback, public-safe filtering.
- `api/v1/analytics.py` — Role-aware `/analytics/dashboard`, `/analytics/summary`, `/analytics/trends`, and `/audit-logs`.
- `api/v1/government.py` — Command Centre KPIs, department routing rules, multi-department coordination, SLA escalations.
- `api/v1/ml.py` — Multilingual NLP enrichment, duplicate detection, chatbot, and voice STT/TTS endpoints.

---

## 4. ⚛️ Key Frontend Modules (`frontend/src/`)
- `components/layout/` — `AppLayout` (`AdminLayout`), `RoleLayout`, `WebsiteSidebarLayout`, `Sidebar`, `MobileNavigationDrawer`.
- `components/ui/` — Reusable `ProfileMenu`, `NotificationBell`, `UserAvatar`, `StatusBadge`, `PriorityBadge`, `StatCard`, `LoadingSkeleton`, `EmptyState`.
- `features/citizen/`, `features/worker/`, `features/admin/`, `features/government/`, `features/public/` — Role-isolated pages and workflows.
