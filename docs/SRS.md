# 📋 Software Requirements Specification (SRS) — CivicFix

## 1. 🎯 Introduction
**CivicFix** is a full-stack civic issue reporting, tracking, and municipal resolution platform designed to connect citizens, field workers, and municipal administrators with transparent workflows, multilingual AI assistance, and deterministic department routing.

---

## 2. 👥 User Roles & Personas
| Role | Primary Responsibilities |
|---|---|
| **Citizen** | Submit civic complaints with photos and GPS coordinates, track live status, explore public issues, rate resolved work, and use the multilingual text/voice assistant. |
| **Field Worker** | View assigned primary and supporting coordination tasks, accept jobs, upload before/after photographic evidence, and mark tasks resolved. |
| **Administrator** | Triage incoming reports, manage departments/categories/wards, configure deterministic routing rules, oversee multi-department coordination, monitor SLAs, and review analytics & audit logs. |

---

## 3. ⚙️ Functional Requirements

### 3.1 Public & Citizen Features
- **FR-1 Issue Reporting:** Citizens can submit reports with title, description, category, severity, GPS coordinates, and image evidence (uploaded to Cloudinary).
- **FR-2 Live Tracking & My Reports:** Citizens can view all personal reports (`/my-reports`), filter by status, inspect timeline updates (`/track`), and rate completed resolutions.
- **FR-3 Public Explorer & Impact:** Anonymous and signed-in users can explore public-safe issues on an interactive Leaflet/OpenStreetMap map (`/explore`) and view reconciled platform metrics (`/impact`).
- **FR-4 Multilingual Chatbot & Voice Assistant:** Supports English, Bengali, and Hindi text/voice queries, report drafting guidance, and authenticated report status lookup.

### 3.2 Field Worker Features
- **FR-5 Assignment Queue:** Workers view primary assignments and supporting department coordination tasks (`/worker`, `/worker/coordination`).
- **FR-6 Evidence & Resolution:** Workers accept assignments, upload before/after photos, and mark work complete. Primary issues cannot be marked resolved while supporting coordination tasks remain incomplete.

### 3.3 Administrator Features
- **FR-7 Command Centre & Analytics:** Real-time KPIs, department performance, ward distribution, resolution time metrics, and date/department filters (`/admin`).
- **FR-8 Deterministic Department Routing:** Configurable category + ward routing rules with priority ordering and manual reassignment (`/admin/routing`).
- **FR-9 Multi-Department Coordination & SLA:** Assign primary and supporting departments, track SLA deadlines, and trigger escalations (`/admin/coordination`, `/admin/sla`).

---

## 4. 🔒 Non-Functional Requirements
- **Security:** Supabase JWT authentication, backend role-based access control (`ProtectedRoute` + FastAPI `require_roles`), and public-safe data filtering (no private citizen/worker details exposed publicly).
- **Reliability:** Graceful fallbacks when external AI/ML services (Gemini or Hugging Face Space) are unavailable or sleeping.
- **Responsiveness:** Mobile-first responsive layouts with off-canvas navigation drawers, tablet compact modes, and desktop sidebars.
- **Accessibility:** Keyboard-accessible menus (`Escape` to close), `aria-*` attributes, and `prefers-reduced-motion` support.
