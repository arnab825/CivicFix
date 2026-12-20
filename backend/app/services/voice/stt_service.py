import logging
import math
from pathlib import Path
import threading
import time
from typing import Any

from pydantic import BaseModel

from app.core.config import get_settings

logger = logging.getLogger("civicfix.voice.stt")


class TranscriptionResult(BaseModel):
    transcript: str = ""
    detected_language: str = "en"
    language_probability: float = 0.0
    duration_seconds: float | None = None
    provider: str = "unavailable"
    model_id: str | None = None
    latency_ms: int = 0
    available: bool = False
    fallback_used: bool = True
    detail: str | None = None


class SpeechToTextService:
    """Thread-safe local open-source Speech-to-Text service (faster-whisper + optional IndicConformer)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._infer_semaphore = threading.BoundedSemaphore(2)
        self._models: dict[str, Any] = {}
        self._failed_keys: set[str] = set()

    def is_available(self) -> bool:
        settings = get_settings()
        if not settings.VOICE_ENABLED or settings.STT_PROVIDER == "disabled":
            return False
        if settings.STT_PROVIDER == "indic_conformer":
            try:
                import transformers  # noqa: F401
                return True
            except ImportError:
                return False
        try:
            import faster_whisper  # noqa: F401
            return True
        except ImportError:
            return False

    def transcribe(
        self,
        audio_path: Path,
        preferred_language: str | None = "auto",
        duration_hint: float | None = None,
    ) -> TranscriptionResult:
        settings = get_settings()
        if not settings.VOICE_ENABLED or settings.STT_PROVIDER == "disabled":
            return TranscriptionResult(
                available=False,
                provider="disabled",
                detail="Voice transcription is disabled on this server; please type your message.",
            )

        lang_hint = preferred_language if preferred_language in {"en", "bn", "hi"} else None
        started = time.perf_counter()

        acquired = self._infer_semaphore.acquire(timeout=settings.VOICE_TIMEOUT_SECONDS)
        if not acquired:
            return TranscriptionResult(
                available=False,
                provider="busy",
                detail="Voice transcription service is busy. Please try again in a moment.",
            )
        try:
            if settings.STT_PROVIDER == "indic_conformer":
                res = self._transcribe_indic_conformer(audio_path, lang_hint, duration_hint)
                if res.available:
                    return res
                # Fall back to faster-whisper if IndicConformer is unavailable locally
                logger.info("IndicConformer unavailable (%s); trying faster-whisper.", res.detail)

            return self._transcribe_faster_whisper(audio_path, lang_hint, duration_hint, started)
        finally:
            self._infer_semaphore.release()

    def _resolve_device(self) -> tuple[str, str]:
        settings = get_settings()
        device = settings.STT_DEVICE
        compute = settings.STT_COMPUTE_TYPE
        if device == "auto":
            try:
                import torch
                device = "cuda" if torch.cuda.is_available() else "cpu"
            except ImportError:
                device = "cpu"
        if device == "cpu" and compute == "float16":
            compute = "int8"
        return device, compute

    def _get_whisper_model(self) -> Any | None:
        settings = get_settings()
        device, compute = self._resolve_device()
        cache_key = f"whisper:{settings.STT_WHISPER_MODEL}:{device}:{compute}"
        if cache_key in self._failed_keys:
            return None
        if cache_key in self._models:
            return self._models[cache_key]

        with self._lock:
            if cache_key in self._models:
                return self._models[cache_key]
            try:
                from faster_whisper import WhisperModel

                print(
                    f"  \033[35m[Voice STT]\033[0m Loading faster-whisper ({settings.STT_WHISPER_MODEL}, {device}/{compute}) ...",
                    flush=True,
                )
                model = WhisperModel(
                    settings.STT_WHISPER_MODEL,
                    device=device,
                    compute_type=compute,
                )
                self._models[cache_key] = model
                print(
                    f"  \033[35m[Voice STT]\033[0m Ready: faster-whisper/{settings.STT_WHISPER_MODEL}",
                    flush=True,
                )
                return model
            except Exception as exc:
                logger.warning("faster-whisper model '%s' unavailable: %s", settings.STT_WHISPER_MODEL, exc)
                self._failed_keys.add(cache_key)
                return None

    def _transcribe_faster_whisper(
        self,
        audio_path: Path,
        lang_hint: str | None,
        duration_hint: float | None,
        started: float,
    ) -> TranscriptionResult:
        settings = get_settings()
        model = self._get_whisper_model()
        if model is None:
            return TranscriptionResult(
                available=False,
                provider="text_only_fallback",
                model_id=f"faster-whisper-{settings.STT_WHISPER_MODEL}",
                detail="Local speech-to-text model is not available on this server. Please type your message.",
            )

        try:
            audio_input = self._decode_to_16k_mono(audio_path)
            segments, info = model.transcribe(
                audio_input,
                language=lang_hint,
                task="transcribe",
                beam_size=5,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 400},
            )
            seg_list = list(segments)
            transcript = " ".join(s.text.strip() for s in seg_list if s.text and s.text.strip()).strip()

            avg_logprob = (
                sum(float(getattr(s, "avg_logprob", -0.5)) for s in seg_list) / len(seg_list)
                if seg_list
                else -1.0
            )
            conf = round(max(0.0, min(1.0, math.exp(avg_logprob))), 3) if seg_list else 0.0
            lang_prob = round(float(getattr(info, "language_probability", conf) or conf), 3)
            detected_lang = str(getattr(info, "language", lang_hint or "en") or "en").lower()
            duration = round(float(getattr(info, "duration", 0.0) or duration_hint or 0.0), 2) or duration_hint

            latency_ms = int((time.perf_counter() - started) * 1000)
            return TranscriptionResult(
                transcript=transcript,
                detected_language=detected_lang,
                language_probability=lang_prob,
                duration_seconds=duration,
                provider="faster_whisper_local",
                model_id=f"faster-whisper-{settings.STT_WHISPER_MODEL}",
                latency_ms=latency_ms,
                available=True,
                fallback_used=False,
                detail=None if transcript else "No clear speech detected in the recording.",
            )
        except Exception as exc:
            logger.warning("faster-whisper transcription failed: %s", exc)
            return TranscriptionResult(
                available=False,
                provider="text_only_fallback",
                model_id=f"faster-whisper-{settings.STT_WHISPER_MODEL}",
                latency_ms=int((time.perf_counter() - started) * 1000),
                detail="Could not transcribe this audio clip. Please try again or type your message.",
            )

    @staticmethod
    def _decode_to_16k_mono(audio_path: Path):
        """Decode audio file to 16 kHz mono float32 numpy array via PyAV (avoids faster-whisper/av metadata_errors)."""
        import av
        import numpy as np

        with av.open(str(audio_path)) as container:
            resampler = av.AudioResampler(format="flt", layout="mono", rate=16000)
            chunks: list[np.ndarray] = []
            for frame in container.decode(audio=0):
                for resampled in resampler.resample(frame):
                    chunks.append(resampled.to_ndarray().reshape(-1))
        if not chunks:
            return np.zeros(0, dtype=np.float32)
        return np.concatenate(chunks).astype(np.float32, copy=False)

    def _transcribe_indic_conformer(
        self,
        audio_path: Path,
        lang_hint: str | None,
        duration_hint: float | None,
    ) -> TranscriptionResult:
        """Optional AI4Bharat IndicConformer-600M-Multilingual local inference (requires HF token + gated access)."""
        settings = get_settings()
        model_id = settings.STT_INDIC_CONFORMER_MODEL
        cache_key = f"indic_conformer:{model_id}"
        if cache_key in self._failed_keys:
            return TranscriptionResult(available=False, detail="IndicConformer previously failed to load.")

        started = time.perf_counter()
        model = self._models.get(cache_key)
        if model is None:
            with self._lock:
                model = self._models.get(cache_key)
                if model is None:
                    try:
                        from transformers import AutoModel
                        token = (settings.HF_API_TOKEN or "").strip() or None
                        model = AutoModel.from_pretrained(
                            model_id,
                            trust_remote_code=True,
                            token=token,
                        )
                        model.eval()
                        self._models[cache_key] = model
                    except Exception as exc:
                        logger.info("IndicConformer unavailable (%s): %s", model_id, exc)
                        self._failed_keys.add(cache_key)
                        return TranscriptionResult(
                            available=False,
                            detail=f"IndicConformer unavailable ({exc}).",
                        )

        try:
            import av
            import numpy as np
            import torch

            with av.open(str(audio_path)) as container:
                resampler = av.AudioResampler(format="flt", layout="mono", rate=16000)
                chunks: list[np.ndarray] = []
                for frame in container.decode(audio=0):
                    for resampled in resampler.resample(frame):
                        chunks.append(resampled.to_ndarray().reshape(-1))
                wav_np = np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float32)

            wav_tensor = torch.from_numpy(wav_np).unsqueeze(0)
            target_lang = lang_hint if lang_hint in {"bn", "hi", "en"} else "hi"
            text = str(model(wav_tensor, target_lang, "ctc") or "").strip()
            return TranscriptionResult(
                transcript=text,
                detected_language=target_lang,
                language_probability=0.9 if text else 0.0,
                duration_seconds=duration_hint,
                provider="indic_conformer_local",
                model_id=model_id,
                latency_ms=int((time.perf_counter() - started) * 1000),
                available=True,
                fallback_used=False,
            )
        except Exception as exc:
            logger.warning("IndicConformer inference failed: %s", exc)
            return TranscriptionResult(available=False, detail=str(exc))

    def reset_failures(self) -> None:
        with self._lock:
            self._failed_keys.clear()
