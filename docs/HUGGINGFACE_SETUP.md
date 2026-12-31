# 🤗 Hugging Face Setup & Usage Guide for CivicFix

CivicFix uses Hugging Face models for **multilingual civic issue processing** (English, Bengali, Hindi):
- **Language Detection** (`papluca/xlm-roberta-base-language-detection`)
- **Translation** (`Helsinki-NLP/opus-mt-bn-en`, `Helsinki-NLP/opus-mt-hi-en`)
- **Civic Issue Classification** (fine-tuned `civicfix-classifier`)
- **Semantic Embeddings / Duplicate Detection** (`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`)

---

## 1. 🔑 Environment Variables (`backend/.env`)

```env
HF_API_TOKEN=hf_your_token_here
HF_MODE=local
HF_TIMEOUT_SECONDS=8.0
HF_LANG_DETECT_MODEL=papluca/xlm-roberta-base-language-detection
HF_TRANSLATION_MODEL_BN_EN=Helsinki-NLP/opus-mt-bn-en
HF_TRANSLATION_MODEL_HI_EN=Helsinki-NLP/opus-mt-hi-en
HF_CLASSIFICATION_MODEL=models/civicfix-classifier
HF_EMBEDDING_MODEL=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
```

### Supported `HF_MODE` Values
- `local` — Runs models locally using PyTorch/Transformers (recommended for local dev with sufficient RAM).
- `inference_api` — Calls Hugging Face Inference API using `HF_API_TOKEN`.
- `https://<username>-<space-name>.hf.space/` — Calls your dedicated Hugging Face Gradio Space (recommended for **Render Free Tier** where RAM is limited to 512 MB).

---

## 2. 💻 Option A: Local Development (`HF_MODE=local`)

1. Activate the backend virtual environment:
   ```powershell
   cd backend
   .\.venv\Scripts\Activate.ps1
   ```
2. Ensure `HF_MODE=local` in `backend/.env`.
3. Start the app from the project root:
   ```powershell
   npm run dev
   ```
   Models will download once into your local Hugging Face cache (`~/.cache/huggingface`) and be reused on subsequent runs.

---

## 3. ☁️ Option B: Free Production Split Architecture (Render + Hugging Face Space)

Because free backend hosts like Render Free provide **512 MB RAM**, running PyTorch locally on Render will exceed memory limits. Instead, host the classifier on a free **Hugging Face Space (16 GB RAM, 2 vCPU)** and call it from Render.

### Step 1: Create a Hugging Face Access Token
1. Go to [Hugging Face Settings → Tokens](https://huggingface.co/settings/tokens).
2. Create a token with **Write** permission (for uploading your model) and **Read** permission (for runtime).

### Step 2: Upload the Fine-Tuned Classifier to a Model Repo
1. Create a new **Model** repository on Hugging Face (e.g. `<username>/civicfix-classifier`).
2. Upload `backend/models/civicfix-classifier` (excluding checkpoints):
   ```powershell
   cd D:\CivicFix\backend
   $env:HF_TOKEN="hf_your_write_token"
   .\.venv\Scripts\python -c "from huggingface_hub import HfApi; HfApi().upload_folder(folder_path='models/civicfix-classifier', repo_id='<username>/civicfix-classifier', repo_type='model', ignore_patterns=['checkpoint-*'])"
   ```

### Step 3: Deploy the Gradio Space
1. Create a new **Space** on Hugging Face (SDK: **Gradio**, Hardware: **CPU basic — 16 GB RAM free**).
2. Push `hf-space/` contents (`app.py`, `requirements.txt`) to your Space repository.
3. In **Space → Settings → Variables and secrets**, add:
   - `CIVICFIX_MODEL_PATH` = `<username>/civicfix-classifier`
   - (Optional) `HF_TOKEN` = your read token for faster downloads.
4. Wait for the Space status to become **Running** (`http://0.0.0.0:7860` in Space logs).

### Step 4: Connect Render Backend to the Space
In your Render Web Service → **Environment**, set:
- `HF_MODE` = `https://<username>-civicfix-classifier.hf.space/`
- `HF_API_TOKEN` = your Hugging Face read token

---

## 4. 🛠️ Troubleshooting

- **Space sleeping / cold start:** Free HF Spaces sleep after inactivity; the first request after idle may take ~15–30s to wake up.
- **Rate limits / slow downloads:** Set `HF_TOKEN` in Space secrets and `HF_API_TOKEN` in `backend/.env` / Render environment variables.
- **Fallback behavior:** If the Space or HF API is unreachable, CivicFix falls back gracefully to deterministic keyword/rule-based classification without crashing issue submission.
