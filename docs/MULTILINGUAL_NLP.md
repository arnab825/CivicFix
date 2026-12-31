# CivicFix Multilingual NLP Integration

## Overview
CivicFix supports citizen civic issue reporting in **English (`en`)**, **Bengali (`bn`)**, and **Hindi (`hi`)** (including mixed/code-switched Banglish and Hinglish inputs) while keeping all administrative workflows consistent in English.

## Selected Hugging Face Models & Licensing
| Capability | Selected Model | License | Rationale |
| :--- | :--- | :--- | :--- |
| Language Detection | Unicode script ranges + romanized lexicon + `papluca/xlm-roberta-base-language-detection` | MIT | `xlm-roberta-base-language-detection` omits Bengali, and `lid218e` is CC-BY-NC-4.0 (1.18 GB). Script + lexicon detection handles `bn`/`hi`/`en` + code-switching in <2ms with zero commercial restrictions. |
| Translation (`bn`/`hi` -> `en`) | `Helsinki-NLP/opus-mt-bn-en`, `Helsinki-NLP/opus-mt-hi-en` | Apache-2.0 | Smallest reliable encoder-decoder models (~75M params, ~300 MB) under a permissive Apache-2.0 license. |
| Multilingual Classification | `MoritzLaurer/mDeBERTa-v3-base-mnli-xnli` | MIT | Zero-shot multilingual NLI classification mapped strictly to existing `issue_categories` slugs, with multilingual keyword + char-ngram Naive Bayes fallback. |
| Semantic Embeddings | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | Apache-2.0 | Compact 384-dim cross-lingual embeddings supporting 50+ languages, stored in existing PostgreSQL/SQLite without a separate vector DB. |

## Architecture & Reliability
- **Modular Services** (`backend/app/services/nlp/`):
  - `LanguageDetectionService`
  - `MultilingualTranslationService`
  - `IssueClassificationService`
  - `MultilingualEmbeddingService`
  - `DuplicateDetectionService`
  - `NLPConfidenceService`
- **Non-blocking Enrichment**: `POST /api/v1/issues` persists the citizen's original report immediately and triggers `enrich_issue_nlp_background()` via FastAPI `BackgroundTasks`. NLP failures never block report submission.
- **Human-in-the-loop**: AI predictions never overwrite citizen-selected categories without confirmation and never automatically reject or close reports.

## Extending to Additional Indian Languages
1. Add the language code and Unicode block (plus optional romanized markers) to `LANGUAGE_CATALOG` in `language_detection_service.py`.
2. Add the `(source_lang, "en")` Hugging Face OPUS-MT / IndicTrans2 model ID to `MultilingualTranslationService.get_model_for_pair()`.
3. Add domain sample keywords/sentences to `classification_service.py` and `embedding_service.py` for offline fallback support.

---

## Semantic Duplicate Detection & Spam/Abuse Screening

### Semantic Duplicate Detection
- **Service**: `DuplicateDetectionService` (`backend/app/services/nlp/duplicate_service.py`) + `GeographicSimilarityService` (`backend/app/services/nlp/geo_service.py`).
- **Retrieval & Scoring**: Uses a SQL latitude/longitude bounding-box pre-filter (`bounding_box(lat, lng, 2.0 km)`) and 180-day window rather than an arbitrary global latest-100 slice, then combines 384-dim multilingual embedding cosine similarity with Haversine proximity, category match, recency, and status weighting (down-weighting `resolved`/`closed` issues).
- **Citizen Workflow**: `ReportIssuePage.tsx` displays `"Similar reports may already exist near this location."` with report code, title, category, status, and distance (zero reporter PII) plus **Support Existing Report** (`POST /api/v1/issues/{id}/reactions`) and **Continue Submitting New Report**.

### Spam & Abuse Screening
- **Services**: `SpamDetectionService`, `AbuseDetectionService`, `ModerationReviewService` (`backend/app/services/nlp/`).
- **Hybrid Screening**: Combines deterministic security checks (XSS/HTML script patterns, external promotional URLs, gibberish/repeated-char detection, repeated identical 24h submissions) and multilingual threat/abuse patterns (`en`/`bn`/`hi`) with `MoritzLaurer/mDeBERTa-v3-base-mnli-xnli` zero-shot NLI when configured.
- **Safety Guarantees**: Legitimate negative civic criticism is never flagged as spam/abuse; AI never auto-bans citizens, auto-rejects reports, or deletes original text.
- **Admin Moderation**: `AdminIssueDetailPage.tsx` separates **A. Semantic Duplicate Detection** and **B. Moderation Review**, backed by `POST /api/v1/issues/{id}/moderation` (`mark_legitimate`, `dismiss_flag`, `confirm_spam`) with `AuditLog` tracking.

### Known Limitations
- When `HF_API_TOKEN` is absent or returns `401/402/403/429`, `model_registry.py` activates a cooldown circuit breaker and falls back to in-process multilingual heuristics/char-ngrams so submission latency stays sub-10ms without blocking citizens.

---

## Multilingual AI Chatbot (`POST /api/v1/ml/chat`)
- **Backend**: `CivicChatbotService` (`backend/app/services/nlp/chatbot_service.py`) detects `en`, `bn`, `hi`, and romanized Banglish/Hinglish (`TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4))` + `MultinomialNB` in `language_detection_service.py`), matches intents via keywords + `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` semantic similarity, and synthesizes replies via Gemini (`GEMINI_API_KEY` / `GEMINI_MODEL`) with localized deterministic fallbacks.
- **Security**: Report status lookups (`CF-YYYY-XXXXXX`) strictly enforce `Issue.reporter_id == current_user.id` and never expose another citizen's report or modify database state.
- **Frontend**: `CivicChatbotWidget.tsx` provides a custom language dropdown (`Auto`, `EN`, `বাংলা`, `हिन्दी`), wrapped starter prompts, agent/user avatars, conversation reset, and visually distinct **Verified Report Record** cards.

---

## Fine-Tuning Your Own Hugging Face Classifier
1. Prepare a labelled JSON dataset (format: `[{"text": "...", "expected_category": "road-damage"}, ...]`; starter set at `backend/app/tests/nlp_eval_dataset.json`).
2. Run the training script:
   ```powershell
   cd D:\CivicFix\backend
   .\.venv\Scripts\python scripts\train_hf_classifier.py --data app\tests\nlp_eval_dataset.json
   ```
3. Point `backend/.env` to the saved model directory:
   ```env
   HF_MODE=local
   HF_CLASSIFICATION_MODEL=models/civicfix-classifier
   ```
4. `IssueClassificationService` automatically loads `models/civicfix-classifier` (`provider="hf_local_finetuned"`).

### Fine-Tuning Evaluation Results (`IndicBERTv2`)
- **Dataset**: `backend/app/tests/nlp_eval_dataset.json` (15-sample benchmark) and `backend/app/tests/nlp_train_dataset.json` (128 balanced samples across all 8 categories in EN, BN, HI, Banglish, and Hinglish).
- **12-Epoch Stratified Evaluation**: `eval_accuracy = 0.8846 (88.46%)`, `eval_macro_f1 = 0.8708`.

---

## AI Provider Matrix: Hugging Face vs. Gemini vs. Deterministic Fallbacks

| CivicFix Use Case | Hugging Face Role | Gemini Role (Optional) | Offline / Fallback Role |
| :--- | :--- | :--- | :--- |
| **Language Detection** (`en`, `bn`, `hi`, Banglish/Hinglish) | Optional `xlm-roberta-base-language-detection` (remote API) | — | Unicode script blocks (`bn`, `hi`) + `char_wb` 2–4 gram `MultinomialNB` |
| **Translation (`bn`/`hi` → `en`)** | `Helsinki-NLP/opus-mt-bn-en`, `Helsinki-NLP/opus-mt-hi-en` | Fallback translation (`GEMINI_MODEL`) | Civic-domain bilingual glossary fallback |
| **Multilingual Issue Classification** | Fine-tuned `models/civicfix-classifier` (`IndicBERTv2`, `88.46%` eval acc) or `mDeBERTa-v3-base-mnli-xnli` | Fallback slug classification | Multilingual keyword + char-ngram Naive Bayes |
| **Cross-Language Duplicate Detection** | `paraphrase-multilingual-MiniLM-L12-v2` (384-dim embeddings) | — | Concept-anchored 384-dim hash projection + Haversine geo-box |
| **Spam & Abuse Screening** | Optional `mDeBERTa-v3-base-mnli-xnli` zero-shot NLI | — | XSS/HTML, URL, gibberish, 24h repeat, EN/BN/HI threat regex |
| **Multilingual Chatbot (`/ml/chat`)** | `paraphrase-multilingual-MiniLM-L12-v2` semantic intent matching | Grounded conversational replies (`GEMINI_API_KEY`) | Localized EN/BN/HI replies + verified DB status cards |
| **Admin Triage & Draft Polish** | — | `/ml/draft-text`, `/ml/recommend-assignment`, `/ml/auto-triage` | Rule-based department/priority & template formatter |

---

## Commands Reference (`.md`)

### Start Full-Stack Development Server (Auto-Restart Enabled)
```bash
npm run dev
```

### Install Hugging Face Local Dependencies (Backend `.venv`)
```powershell
cd backend
.\.venv\Scripts\pip install torch --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\pip install huggingface_hub transformers sentence-transformers
```

### Run Backend Tests (API, Multilingual NLP, Moderation & Duplicates, Chatbot)
```powershell
cd backend
.\.venv\Scripts\python -m pytest app/tests/test_api.py app/tests/test_nlp.py app/tests/test_moderation_and_duplicates.py app/tests/test_chatbot.py -v
```

### Run Frontend Build, Lint & Unit Tests
```powershell
cd frontend
npm run build
npm run lint
npm test
```


## Text-to-Speech (TTS) Providers

Configured via `TTS_PROVIDER` in `backend/.env` (implemented in `backend/app/services/voice/tts_service.py`):

| `TTS_PROVIDER` | Details | Voices / Models | Render Free Compatible |
|---|---|---|---|
| `edge_tts` *(active)* | Free neural TTS via `edge-tts>=7.0.0` (`audio/mpeg`), cached with proper MIME type on hits | `en-IN-NeerjaNeural`, `bn-IN-TanishaaNeural`, `hi-IN-SwaraNeural` | Yes (zero local RAM/GPU) |
| `indic_parler` | Local `parler-tts>=0.2.3` (`soundfile>=0.14.0`). Requires `torch==2.5.1` (`torchaudio==2.5.1`) because newer `torch` removed `torch.jit.script` | `ai4bharat/indic-parler-tts` | No |
| `mms_vits` | Local `transformers` VITS (`facebook/mms-tts-*`). Strips non-ASCII tokens when `lang == "en"` for cleaner mixed-script greetings | `facebook/mms-tts-eng`, `ben`, `hin` | No |
