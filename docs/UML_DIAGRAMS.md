# 📐 UML & Architecture Diagrams — CivicFix

## 🖼️ Overview Infographic

![CivicFix Architecture & User Workflow](images/civicfix-workflow.jpg)

## 1. ☁️ High-Level Deployment Architecture

```mermaid
flowchart LR
  User["Citizen / Worker / Admin Browser"] --> Vercel["Vercel (React 19 + Vite SPA)"]
  Vercel -->|"REST API (JWT)"| Render["Render Free (FastAPI Backend)"]
  Render -->|"SQLAlchemy / Pooler"| Supabase["Supabase (PostgreSQL + Auth)"]
  Render -->|"Image Upload"| Cloudinary["Cloudinary Storage"]
  Render -->|"Chat & Drafting"| Gemini["Google Gemini API"]
  Render -->|"HF_MODE=Space URL"| HFSpace["Hugging Face Space (16 GB RAM Gradio + civicfix-classifier)"]
```

---

## 2. 🔄 Issue Lifecycle State Diagram

```mermaid
stateDiagram-v2
  [*] --> submitted: Citizen submits report
  submitted --> under_review: Admin opens triage
  under_review --> verified: Admin verifies issue
  under_review --> rejected: Invalid / duplicate
  verified --> assigned: Routed to department & worker
  assigned --> in_progress: Worker accepts & starts
  in_progress --> resolved: Worker uploads after-evidence & completes
  resolved --> closed: Citizen / Admin confirms
  resolved --> reopened: Issue recurs
  reopened --> assigned
```

---

## 3. ⏱️ Report Submission & Routing Sequence Diagram

```mermaid
sequenceDiagram
  actor Citizen
  participant UI as React Frontend
  participant API as FastAPI Backend
  participant NLP as HF / Keyword Classifier
  participant DB as Supabase PostgreSQL

  Citizen->>UI: Submit issue + photo + GPS
  UI->>API: POST /api/v1/issues
  API->>DB: Save issue (status = submitted)
  API->>NLP: Detect language, translate, classify
  NLP-->>API: Category suggestion + confidence
  API->>DB: Apply deterministic ward/category routing rule
  DB-->>UI: Return report_code & routed department
```

---

## 4. 🗄️ Core Entity-Relationship (ER) Diagram

```mermaid
erDiagram
  PROFILE ||--o{ ISSUE : reports
  DEPARTMENT ||--o{ ISSUE : handles
  ISSUE_CATEGORY ||--o{ ISSUE : categorizes
  WARD ||--o{ ISSUE : locates
  ISSUE ||--o{ ISSUE_IMAGE : has
  ISSUE ||--o{ ASSIGNMENT : assigned_to
  ISSUE ||--o{ COORDINATION_TASK : coordinates
  DEPARTMENT ||--o{ COORDINATION_TASK : supports
```
