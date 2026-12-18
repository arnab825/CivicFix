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

