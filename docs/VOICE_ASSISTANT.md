# CivicFix Free & Open-Source Multilingual Voice Assistant

CivicFix extends its existing multilingual chatbot (`CivicChatbotWidget.tsx` + `CivicChatbotService`) with **free, open-source voice input (STT)** and **voice output (TTS)** for **English**, **Bengali**, and **Hindi**, without using any paid speech APIs.

---

## 1. End-to-End Voice Workflow

```mermaid
flowchart LR
    U["Citizen (Browser)"] -->|"1. Explicit Mic Click (MediaRecorder)"| API["POST /api/v1/ml/voice/transcribe"]
    API -->|"2. Validate size/duration/MIME"| AP["VoiceAudioProcessingService"]
    AP -->|"3. Ephemeral temp file (auto-deleted)"| STT["SpeechToTextService (faster-whisper / IndicConformer)"]
    STT -->|"4. Transcript + ASR hint"| VLS["VoiceLanguageService (LanguageDetectionService)"]
    VLS -->|"5. Editable Transcript Preview"| U
    U -->|"6. Citizen reviews & clicks Send"| CHAT["POST /api/v1/ml/chat (CivicChatbotService)"]
    CHAT -->|"7. Intent + Ownership DB Check + Classification"| GEM["Gemini (Grounded in VERIFIED_DATA) / Fallback"]
    GEM -->|"8. Reply + ReportDraft / Verified Cards"| U
    U -->|"9. Click Listen / Voice Mode ON"| TTS_API["POST /api/v1/ml/voice/synthesize"]
    TTS_API -->|"10. Chunked synthesis + LRU cache"| TTS["TextToSpeechService (edge-tts / Indic Parler-TTS / MMS-TTS)"]
    TTS -->|"11. WAV audio playback (Pause / Stop)"| U
```

---

## 2. Open-Source Model Selection & Evaluation

### Speech-to-Text (STT)
| Model | License | Access | Hardware / Size | Notes |
|---|---|---|---|---|
| **`faster-whisper` (`small`, `int8`)** *(Default)* | MIT | Ungated | ~500 MB RAM (`int8` CPU) | Fast CPU inference with Silero VAD noise filtering; decodes WebM/WAV/OGG/MP3 via PyAV (`av`) without system `ffmpeg`. |
| **`ai4bharat/indic-conformer-600m-multilingual`** *(Optional)* | MIT | **Gated** (`HF_API_TOKEN` + terms accepted) | ~2.4 GB RAM | Higher accuracy on native Bengali/Hindi/Indic accents; configurable via `STT_PROVIDER=indic_conformer`. |

### Text-to-Speech (TTS)
| Model | License | Language Coverage | Hardware / Notes |
|---|---|---|---|
| **`edge-tts`** *(Active Default)* | Free Neural (no API key) | EN-IN, BN-IN, HI-IN | `en-IN-NeerjaNeural`, `bn-IN-TanishaaNeural`, `hi-IN-SwaraNeural`; fast `audio/mpeg` output, zero local RAM/GPU, Render Free compatible. |
| **`ai4bharat/indic-parler-tts`** *(Optional local)* | Apache 2.0 | EN + 20 Indic (BN, HI) | Removed from `requirements.txt` because `parler-tts 0.2.3` pins `transformers==4.46.1` and requires `torch==2.5.1` (`torch.jit.script`). |
| **`facebook/mms-tts-*`** *(Optional local)* | CC-BY-NC 4.0 | EN, BN, HI | Strips non-ASCII tokens when `lang == "en"` for cleaner mixed-script greetings; lower prosody than `edge-tts`. |
| **`ai4bharat/IndicF5`** *(Optional)* | MIT | 11 Indic (BN, HI; no standalone EN) | Diffusion flow-matching; requires reference speaker WAV prompt. |
| **`bodhan-ai/indic-speak`** *(Evaluated, not default)* | Indic Open Model License v1.0 | EN + 22 Indic | ~3B–4B Llama-based (`bfloat16` + SNAC/Vocos); requires GPU VRAM, unsuitable for CPU-only/free-tier hosting. |

---

## 3. Architecture & Services

| Layer | File | Responsibility |
|---|---|---|
| **Audio Validation** | `backend/app/services/voice/audio_processing_service.py` | Validates extension, MIME type, 5 MB size cap, and 45s max duration via `wave` / PyAV; deletes temp files in `finally`. |
| **STT Engine** | `backend/app/services/voice/stt_service.py` | Thread-safe lazy singleton with `BoundedSemaphore(2)` and PyAV 16 kHz mono float32 decoding. |
| **Language Resolver** | `backend/app/services/voice/voice_language_service.py` | Reuses `LanguageDetectionService` on transcripts with ASR acoustic fallback. |
| **TTS Engine** | `backend/app/services/voice/tts_service.py` | Sentence-aware chunking (`220` chars, splits on `.`, `!`, `?`, `।`), `OrderedDict` LRU cache (`64` items), `BoundedSemaphore(1)`, and `text_only_fallback`. |
| **Chatbot & Drafting** | `backend/app/services/nlp/chatbot_service.py` | `draft_report` intent + `ReportDraft` via `IssueClassificationService`, Gemini grounding, and EN/BN/HI fallback. |
| **Frontend Widget** | `frontend/src/components/chat/CivicChatbotWidget.tsx` | Mic recording indicator, editable transcript review card, Voice Mode toggle, Listen/Pause/Resume/Stop controls, and **Draft Report Ready** card. |
| **Report Pre-fill** | `frontend/src/features/citizen/pages/ReportIssuePage.tsx` | Pre-fills title, description, language, and suggested category from `location.state.voiceDraft`; citizen reviews and submits manually. |

---

## 4. API Endpoints

- `GET /api/v1/ml/voice/health` — Reports `voice_enabled`, `stt_provider`, `stt_available`, `tts_provider`, `tts_available`, and upload limits.
- `POST /api/v1/ml/voice/transcribe` — Multipart audio upload (`file`, `preferred_language`); returns transcript, detected language, confidence, latency, and `available`.
- `POST /api/v1/ml/voice/synthesize` — JSON `{ text, language }`; returns `{ available, audio_base64, mime_type, cache_hit, latency_ms, detail }`.
- `POST /api/v1/ml/chat` — Existing multilingual chatbot endpoint extended with `report_draft` for voice/text issue drafting.

---

## 5. Security, Privacy & Deployment

- **Privacy:** Microphone recording is **never always-on**. Audio is recorded only after explicit user click, streamed to ephemeral temp storage for transcription, and deleted immediately in `finally`.
- **Citizen Control:** Transcripts are shown in an editable preview card and **never auto-submitted**; drafted issues open in `/report` for citizen review and map pinning.
- **Authorization & Rate Limits:** All `/api/v1/ml/*` routes are rate-limited (`60 req/min` compute tier). `check_status` strictly filters by `Issue.reporter_id == current_user.id`. Voice commands cannot trigger admin or moderation actions.
- **Local Dev vs. Render Free (512 MB RAM):**
  - **Local Dev (`backend/requirements.txt`):** Runs `faster-whisper` (`small`, `int8` CPU) locally.
  - **Production (`backend/requirements-render.txt`):** Excludes PyTorch/speech packages to stay within Render Free's 512 MB RAM; `/voice/transcribe` and `/voice/synthesize` automatically return `available: false` (`text_only_fallback`) while text chat and reporting continue working normally.

---

## 6. Measured Evaluation Results (Local CPU)

- **Environment:** Python `3.12.10`, `torch 2.16.0+cpu`, `cuda: False`, 16 CPU cores.
- **`faster-whisper-small` (`cpu/int8`) on English spoken WAV (`"Deep pothole on main road near the school"`):**
  - Cold start (load + transcribe): `7.79s`–`8.25s`
  - Warm clean inference latency: `2271 ms` (`'Deep Pothole on Main Road near the school.'`, **0.0% WER**)
  - Warm noisy inference latency (synthetic Gaussian noise + Silero VAD): `2668 ms` (`'Deep Pothole on Main Road near the school.'`, **0.0% WER**)
- **TTS Status:** `TTS_PROVIDER=edge_tts` is active in `backend/.env` and works in both local dev and 512 MB Render Free without PyTorch. Cache hits preserve `audio/mpeg` MIME type.
- **Limitations:** Live Bengali/Hindi WER on real microphone recordings depends on local `faster-whisper` weights; `edge-tts` requires outbound internet access from the backend.
