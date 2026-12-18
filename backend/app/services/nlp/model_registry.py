import logging
import threading
import time
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger("civicfix.nlp")

HF_INFERENCE_BASE = "https://router.huggingface.co/hf-inference/models"


class HFModelRegistry:
    """Thread-safe lazy registry for Hugging Face Inference API calls and optional local models."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._local_cache: dict[str, Any] = {}
        self._failed_models: set[str] = set()
        self._api_cooldown_until: float = 0.0

    def is_hf_api_configured(self) -> bool:
        if time.monotonic() < self._api_cooldown_until:
            return False
        settings = get_settings()
        if settings.HF_MODE == "local":
            return False
        token = (settings.HF_API_TOKEN or "").strip()
        return bool(token and not token.startswith("your-"))

    def is_local_enabled(self) -> bool:
        settings = get_settings()
        return settings.HF_MODE in {"local", "hybrid"}

    def health_check(self) -> dict[str, Any]:
        settings = get_settings()
        return {
            "hf_mode": settings.HF_MODE,
            "hf_api_configured": self.is_hf_api_configured(),
            "local_models_loaded": list(self._local_cache.keys()),
            "failed_models": sorted(self._failed_models),
            "models": {
                "language_detection": settings.HF_LANG_DETECT_MODEL,
                "translation_bn_en": settings.HF_TRANSLATION_MODEL_BN_EN,
                "translation_hi_en": settings.HF_TRANSLATION_MODEL_HI_EN,
                "classification": settings.HF_CLASSIFICATION_MODEL,
                "embedding": settings.HF_EMBEDDING_MODEL,
            },
        }

    def post_inference_api(
        self,
        model_id: str,
        payload: dict[str, Any],
        timeout: float | None = None,
    ) -> Any | None:
        """Call Hugging Face Inference API safely with timeout and error handling."""
        if not self.is_hf_api_configured():
            return None

        settings = get_settings()
        effective_timeout = timeout or settings.HF_TIMEOUT_SECONDS
        headers = {
            "Authorization": f"Bearer {settings.HF_API_TOKEN.strip()}",
            "Content-Type": "application/json",
        }
        url = f"{HF_INFERENCE_BASE}/{model_id}"
        try:
            resp = httpx.post(url, headers=headers, json=payload, timeout=effective_timeout)
            if resp.status_code == 200:
                return resp.json()
            if resp.status_code in {401, 402, 403}:
                self._api_cooldown_until = time.monotonic() + 300.0
                logger.warning(
                    "HF Inference API returned %s for %s; enabling 300s fallback cooldown.",
                    resp.status_code,
                    model_id,
                )
            elif resp.status_code == 429:
                self._api_cooldown_until = time.monotonic() + 60.0
                logger.warning("HF Inference API rate-limited (429); enabling 60s cooldown.")
            else:
                logger.warning(
                    "HF Inference API returned %s for model %s",
                    resp.status_code,
                    model_id,
                )
            return None
        except Exception as exc:
            logger.warning("HF Inference API failed for %s: %s", model_id, exc)
            return None

    def get_local_pipeline(self, key: str, loader: Any) -> Any | None:
        """Lazily load and cache a local Hugging Face pipeline/model if local mode is enabled."""
        if not self.is_local_enabled() or key in self._failed_models:
            return None

        if key in self._local_cache:
            return self._local_cache[key]

        with self._lock:
            if key in self._local_cache:
                return self._local_cache[key]
            try:
                print(f"  \033[35m[AI Model]\033[0m Loading local Hugging Face: {key} ...", flush=True)
                loaded = loader()
                self._local_cache[key] = loaded
                print(f"  \033[35m[AI Model]\033[0m Ready: {key}", flush=True)
                return loaded
            except Exception as exc:
                logger.info("Local HF model '%s' unavailable, using fallback: %s", key, exc)
                self._failed_models.add(key)
                return None

    def reset_failures(self) -> None:
        with self._lock:
            self._failed_models.clear()
            self._api_cooldown_until = 0.0


model_registry = HFModelRegistry()
