# CivicFix Split Deployment Architecture (Vercel + Render + Hugging Face)

CivicFix uses a **three-tier split deployment architecture** designed to run completely on free-tier cloud infrastructure while still serving a 1.11 GB fine-tuned multilingual `IndicBERTv2` classifier.

---

## 1. Why Split Architecture?

- **Render Free Tier** provides **512 MB RAM**, which is ideal for FastAPI, Supabase PostgreSQL, Gmail SMTP, and lightweight API orchestration, but cannot install or load PyTorch (`transformers` / `sentence-transformers` exceed 512 MB RAM).
- **Hugging Face Spaces** enforces a **1 GB repository storage cap** on Space Git repos, while `civicfix-classifier/model.safetensors` is **1.06 GB** (~1.11 GB total).
- **Solution:**
  1. **Vercel** hosts the React 19 + Vite SPA frontend.
  2. **Render Free** hosts the lightweight FastAPI backend using `backend/requirements-render.txt` (no PyTorch) and calls the remote classifier over HTTP.
  3. **Hugging Face Gradio Space** hosts the inference service (`hf-space/app.py`) on free ZeroGPU/CPU compute and downloads the 1.11 GB model weights at startup from a **Hugging Face Model Repository** (which has no 1 GB cap).

---

## 2. Deployment Architecture Model

```mermaid
flowchart TB
    subgraph Client["Client Tier"]
        U["Citizen / Field Worker / Admin Browser"]
    end

    subgraph Vercel["Frontend Hosting (Vercel)"]
        V["React 19 + Vite SPA (frontend/dist)<br/>SPA Rewrite: frontend/vercel.json"]
    end

    subgraph Render["Backend Hosting (Render Free · 512 MB RAM · Python 3.12.10)"]
        R["FastAPI + Uvicorn (civicfix-5xse.onrender.com)<br/>Deps: backend/requirements-render.txt (No PyTorch)"]
        FB["In-Process Fallback<br/>Multilingual Keywords + Char-NB"]
    end

    subgraph HuggingFace["ML Hosting (Hugging Face Free Tier)"]
        HS["HF Gradio Space (arnab825-civicfix-classifier.hf.space)<br/>ZeroGPU · hf-space/app.py"]
        HM["HF Model Hub (arnab825/civicfix-classifier)<br/>Fine-tuned IndicBERTv2 (1.11 GB)"]
    end

    subgraph Managed["Managed Data & External Services"]
        SB["Supabase<br/>PostgreSQL (IPv4 Session Pooler :5432) + Auth + Storage"]
        CL["Cloudinary<br/>Issue Evidence Image CDN"]
        GM["Gmail SMTP<br/>STARTTLS :587 (skips *.demo / *.test)"]
        GEM["Gemini / HF Inference API<br/>Secondary AI Fallback"]
    end

    U -->|"HTTPS"| V
    V -->|"REST API (/api/v1)"| R
    V -->|"Auth / Realtime"| SB
    V -->|"Direct Image Upload"| CL
    R -->|"SQLAlchemy + psycopg (IPv4)"| SB
    R -->|"Notifications & Contact Us"| GM
    R -->|"POST /gradio_api/call/classify"| HS
    HS -->|"Loads weights at startup"| HM
    R -->|"If Space times out"| GEM
    R -->|"If APIs unavailable"| FB
```

### Request & AI Classification Flow

```mermaid
sequenceDiagram
    participant B as Browser (Vercel SPA)
    participant API as FastAPI (Render 512 MB)
    participant HF as HF Gradio Space (ZeroGPU)
    participant DB as Supabase Postgres (IPv4 Pooler)

    B->>API: POST /api/v1/ml/classify (EN / BN / HI)
    API->>HF: POST /gradio_api/call/classify
    alt HF Space Ready
        HF-->>API: { label, score, candidates }
    else Timeout / Sleeping
        API->>API: Fallback (HF API -> Gemini -> Char-NB)
    end
    API-->>B: Predicted Category + Confidence
    B->>API: POST /api/v1/issues
    API->>DB: Save Issue (IPv4 Session Pooler :5432)
    DB-->>API: Saved Issue Record
    API-->>B: 201 Created
```

---

## 3. Repository Files Supporting This Architecture

| Component | File | Purpose |
|---|---|---|
| **Vercel SPA Routing** | `frontend/vercel.json` | Rewrites all routes (`/(.*)`) to `/index.html` for React Router. |
| **Render Python Pin** | `backend/.python-version` | Pins Python `3.12.10` so Render uses prebuilt wheels (`pydantic-core`, `scikit-learn`, `psycopg`) instead of Python 3.14 source builds. |
| **Render Dependencies** | `backend/requirements-render.txt` | Mirrors `requirements.txt` without `transformers` and `sentence-transformers` so Render stays under 512 MB RAM. |
| **Backend Config** | `backend/app/core/config.py` | Defines `HF_GRADIO_CLASSIFIER_URL` and `HF_MODE`. |
| **Remote Classifier Client** | `backend/app/services/nlp/classification_service.py` | `_classify_via_gradio_space()` calls `<HF_GRADIO_CLASSIFIER_URL>/gradio_api/call/classify` before falling back to HF Inference API, Gemini, or keyword/Naive Bayes. |
| **Email Guard** | `backend/app/services/email_service.py` | Sends via Gmail SMTP (`STARTTLS`) and skips non-deliverable demo/test domains (`*.demo`, `*.test`, `*.example`, etc.). |
| **HF Space App** | `hf-space/app.py` | Gradio interface with `@spaces.GPU` decorator; loads `CIVICFIX_MODEL_PATH` from HF Model Hub. |
| **HF Space Dependencies** | `hf-space/requirements.txt` | `gradio`, `spaces`, `transformers`, `torch`, `safetensors`. |

---

## 4. Platform Setup

### A. Hugging Face Model Hub + Gradio Space (ML Layer)

1. **Model Repository (`arnab825/civicfix-classifier`):**
   - Stores `config.json`, `model.safetensors`, `tokenizer.json`, `tokenizer_config.json`, and `training_args.bin` (excluding `checkpoint-*` folders).
2. **Gradio Space (`arnab825/civicfix-classifier`):**
   - **SDK:** Gradio (Blank)
   - **Hardware:** ZeroGPU (Free) or CPU Basic (Free)
   - **Files:** `hf-space/app.py`, `hf-space/requirements.txt`
   - **Space Variable:**
     - `CIVICFIX_MODEL_PATH=arnab825/civicfix-classifier`
   - **Live API Base URL:** `https://arnab825-civicfix-classifier.hf.space`

---

### B. Render Free Web Service (Backend API)

- **Root Directory:** `backend`
- **Language / Runtime:** `Python 3`
- **Build Command:** `pip install -r requirements-render.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Instance Type:** `Free ($0 / month, 512 MB RAM)`

**Required Environment Variables (no secrets committed):**
```env
APP_NAME=CivicFix API
ENVIRONMENT=production
DEBUG=false
API_V1_PREFIX=/api/v1
CORS_ORIGINS=https://<your-vercel-app>.vercel.app

DATABASE_URL=postgresql+psycopg://postgres:<password>@db.<project>.supabase.co:5432/postgres
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_ANON_KEY=<supabase-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
SUPABASE_JWT_SECRET=<supabase-jwt-secret>
SUPABASE_STORAGE_BUCKET=issue-images
DEMO_MODE=false

HF_MODE=inference_api
HF_TIMEOUT_SECONDS=8.0
HF_CLASSIFICATION_MODEL=MoritzLaurer/mDeBERTa-v3-base-mnli-xnli
HF_GRADIO_CLASSIFIER_URL=https://arnab825-civicfix-classifier.hf.space
HF_API_TOKEN=<hf-token>

GEMINI_API_KEY=<gemini-key>
GEMINI_MODEL=gemini-4-hydrogen

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=<your-gmail>
SMTP_PASSWORD=<16-char-app-password>
SMTP_FROM="CivicFix <your-gmail>"
```

---

### C. Vercel (Frontend SPA)

- **Root Directory:** `frontend`
- **Framework Preset:** `Vite`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

**Required Environment Variables:**
```env
VITE_API_URL=https://<your-render-service>.onrender.com/api/v1
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<supabase-anon-key>
VITE_CLOUDINARY_CLOUD_NAME=<cloud-name>
VITE_CLOUDINARY_UPLOAD_PRESET=<upload-preset>
```

---

## 5. Post-Deploy Verification & Limitations

1. **CORS:** Update `CORS_ORIGINS` on Render to match your exact `https://<your-vercel-app>.vercel.app` domain (without trailing slash).
2. **Supabase Auth Redirects:** In **Supabase Dashboard → Authentication → URL Configuration**, set **Site URL** to `https://<your-vercel-app>.vercel.app` and add `https://<your-vercel-app>.vercel.app/**` to **Redirect URLs**.
3. **Cold Starts:**
   - Render Free spins down after 15 minutes of inactivity (~30–50s wake-up on the first request).
   - If the HF Space is asleep or times out beyond `HF_TIMEOUT_SECONDS`, `IssueClassificationService` automatically falls back to HF Inference API, Gemini, or the built-in multilingual keyword + Naive Bayes classifier so issue submission never fails.
