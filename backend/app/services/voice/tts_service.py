from collections import OrderedDict
import hashlib
import io
import logging
import re
import threading
import time
from typing import Any
import wave

from pydantic import BaseModel

from app.core.config import get_settings

logger = logging.getLogger("civicfix.voice.tts")

_SPEAKER_PROMPTS: dict[str, str] = {
    "en": "A clear, calm, natural municipal helpdesk voice speaking at a steady pace with minimal background noise.",
    "bn": "A clear, natural Bengali voice speaking politely at a moderate pace with very clean audio.",
    "hi": "A clear, natural Hindi voice speaking politely at a moderate pace with very clean audio.",
}

_MMS_VITS_MODELS: dict[str, str] = {
    "en": "facebook/mms-tts-eng",
    "bn": "facebook/mms-tts-ben",
    "hi": "facebook/mms-tts-hin",
}

_EDGE_VOICES: dict[str, str] = {
    "en": "en-IN-NeerjaNeural",
    "bn": "bn-IN-TanishaaNeural",
    "hi": "hi-IN-SwaraNeural",
}


class TTSResult(BaseModel):
    audio_bytes: bytes = b""
    mime_type: str = "audio/wav"
    language: str = "en"
    provider: str = "text_only_fallback"
    model_id: str | None = None
    sample_rate: int = 16000
    chunks_synthesized: int = 0
    cache_hit: bool = False
    latency_ms: int = 0
    available: bool = False
    detail: str | None = None


class TextToSpeechService:
    """Thread-safe local open-source Text-to-Speech service with sentence chunking and LRU audio cache."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._infer_semaphore = threading.BoundedSemaphore(1)
        self._models: dict[str, Any] = {}
        self._failed_keys: set[str] = set()
        self._audio_cache: OrderedDict[str, tuple[bytes, int, str]] = OrderedDict()

    def is_available(self) -> bool:
        settings = get_settings()
        if not settings.VOICE_ENABLED or settings.TTS_PROVIDER == "disabled":
            return False
        if settings.TTS_PROVIDER == "edge_tts":
            try:
                import edge_tts  # noqa: F401
                return True
            except Exception:
                return False
        if settings.TTS_PROVIDER == "indic_parler":
            try:
                import parler_tts  # noqa: F401
                import transformers  # noqa: F401
                return True
            except Exception:
                return False
        try:
            import transformers  # noqa: F401
            import torch  # noqa: F401
            return True
        except ImportError:
            return False

    def synthesize(self, text: str, language: str = "en") -> TTSResult:
        settings = get_settings()
        cleaned = (text or "").strip()
        lang = language if language in {"en", "bn", "hi"} else "en"
        if lang == "en" and cleaned and settings.TTS_PROVIDER != "edge_tts":
            # Strip non-ASCII script tokens (e.g., mixed-script greetings) so English VITS reads cleanly.
            cleaned = re.sub(r"\s+", " ", re.sub(r"[^\x00-\x7F]+", " ", cleaned)).strip()

        if not cleaned:
            return TTSResult(
                language=lang,
                provider="empty_text",
                detail="No text provided for speech synthesis.",
            )
        if not settings.VOICE_ENABLED or settings.TTS_PROVIDER == "disabled":
            return TTSResult(
                language=lang,
                provider="disabled",
                detail="Local text-to-speech is disabled on this server.",
            )

        clipped = cleaned[: settings.TTS_MAX_TEXT_CHARS]
        cache_key = hashlib.sha256(
            f"{settings.TTS_PROVIDER}:{lang}:{clipped}".encode("utf-8")
        ).hexdigest()

        with self._lock:
            cached = self._audio_cache.get(cache_key)
            if cached is not None:
                self._audio_cache.move_to_end(cache_key)
                wav_bytes, sr, model_id = cached
                return TTSResult(
                    audio_bytes=wav_bytes,
                    mime_type="audio/mpeg" if settings.TTS_PROVIDER == "edge_tts" else "audio/wav",
                    language=lang,
                    provider=f"{settings.TTS_PROVIDER}_cache",
                    model_id=model_id,
                    sample_rate=sr,
                    chunks_synthesized=0,
                    cache_hit=True,
                    latency_ms=0,
                    available=True,
                )

        started = time.perf_counter()
        acquired = self._infer_semaphore.acquire(timeout=settings.VOICE_TIMEOUT_SECONDS)
        if not acquired:
            return TTSResult(
                language=lang,
                provider="busy",
                detail="Voice synthesis is busy; please try again shortly.",
            )
        try:
            chunks = self._chunk_text(clipped, settings.TTS_CHUNK_CHARS)
            res = self._synthesize_chunks(chunks, lang, started)
            if res.available and res.audio_bytes:
                with self._lock:
                    self._audio_cache[cache_key] = (
                        res.audio_bytes,
                        res.sample_rate,
                        res.model_id or settings.TTS_PROVIDER,
                    )
                    self._audio_cache.move_to_end(cache_key)
                    while len(self._audio_cache) > settings.TTS_CACHE_MAX_ITEMS:
                        self._audio_cache.popitem(last=False)
            return res
        finally:
            self._infer_semaphore.release()

    def _synthesize_chunks(self, chunks: list[str], lang: str, started: float) -> TTSResult:
        settings = get_settings()
        provider = settings.TTS_PROVIDER

        if provider == "indic_parler":
            out = self._run_indic_parler(chunks, lang, started)
            if out.available:
                return out
            return out

        if provider == "edge_tts":
            return self._run_edge_tts(chunks, lang, started)

        if provider == "indic_f5":
            return self._run_indic_f5(chunks, lang, started)

        if provider == "mms_vits":
            return self._run_mms_vits(chunks, lang, started)

        return TTSResult(
            language=lang,
            provider="text_only_fallback",
            latency_ms=int((time.perf_counter() - started) * 1000),
            detail=f"Unsupported TTS provider '{provider}'.",
        )

    def _run_edge_tts(self, chunks: list[str], lang: str, started: float) -> TTSResult:
        import asyncio
        import concurrent.futures

        voice = _EDGE_VOICES.get(lang, _EDGE_VOICES["en"])
        full_text = " ".join(chunks)

        async def _generate() -> bytes:
            import edge_tts

            communicate = edge_tts.Communicate(full_text, voice)
            audio = bytearray()
            async for message in communicate.stream():
                if message["type"] == "audio":
                    audio.extend(message["data"])
            return bytes(audio)

        try:
            with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
                audio_bytes = pool.submit(asyncio.run, _generate()).result(timeout=30)
            if not audio_bytes:
                return TTSResult(
                    language=lang,
                    provider="text_only_fallback",
                    model_id=voice,
                    latency_ms=int((time.perf_counter() - started) * 1000),
                    detail="Edge TTS returned empty audio.",
                )
            return TTSResult(
                audio_bytes=audio_bytes,
                mime_type="audio/mpeg",
                language=lang,
                provider="edge_tts",
                model_id=voice,
                sample_rate=24000,
                chunks_synthesized=len(chunks),
                latency_ms=int((time.perf_counter() - started) * 1000),
                available=True,
            )
        except Exception as exc:
            logger.warning("Edge TTS synthesis failed (%s): %s", voice, exc)
            return TTSResult(
                language=lang,
                provider="text_only_fallback",
                model_id=voice,
                latency_ms=int((time.perf_counter() - started) * 1000),
                detail="Speech synthesis failed; displaying text response.",
            )

    def _run_indic_parler(self, chunks: list[str], lang: str, started: float) -> TTSResult:
        settings = get_settings()
        model_id = settings.TTS_INDIC_PARLER_MODEL
        cache_key = f"parler:{model_id}"
        if cache_key in self._failed_keys:
            return TTSResult(
                language=lang,
                provider="text_only_fallback",
                model_id=model_id,
                detail="Indic Parler-TTS is unavailable on this server.",
            )

        bundle = self._models.get(cache_key)
        if bundle is None:
            with self._lock:
                bundle = self._models.get(cache_key)
                if bundle is None:
                    try:
                        from parler_tts import ParlerTTSForConditionalGeneration
                        import torch
                        from transformers import AutoTokenizer

                        device = "cuda" if torch.cuda.is_available() else "cpu"
                        print(f"  \033[35m[Voice TTS]\033[0m Loading {model_id} on {device} ...", flush=True)
                        model = ParlerTTSForConditionalGeneration.from_pretrained(model_id).to(device)
                        tok = AutoTokenizer.from_pretrained(model_id)
                        desc_tok = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
                        bundle = (model, tok, desc_tok, device)
                        self._models[cache_key] = bundle
                        print(f"  \033[35m[Voice TTS]\033[0m Ready: {model_id}", flush=True)
                    except Exception as exc:
                        logger.info("Indic Parler-TTS unavailable (%s): %s", model_id, exc)
                        self._failed_keys.add(cache_key)
                        return TTSResult(
                            language=lang,
                            provider="text_only_fallback",
                            model_id=model_id,
                            latency_ms=int((time.perf_counter() - started) * 1000),
                            detail="Local TTS model (Indic Parler-TTS) is not installed on this server.",
                        )

        try:
            import numpy as np
            import torch

            model, tok, desc_tok, device = bundle
            desc_text = _SPEAKER_PROMPTS.get(lang, _SPEAKER_PROMPTS["en"])
            desc_inputs = desc_tok(desc_text, return_tensors="pt").to(device)
            sr = int(getattr(model.config, "sampling_rate", 44100))

            pcm_arrays: list[np.ndarray] = []
            with torch.no_grad():
                for chunk in chunks:
                    prompt_inputs = tok(chunk, return_tensors="pt").to(device)
                    audio = model.generate(
                        input_ids=desc_inputs.input_ids,
                        attention_mask=desc_inputs.attention_mask,
                        prompt_input_ids=prompt_inputs.input_ids,
                        prompt_attention_mask=prompt_inputs.attention_mask,
                    )
                    pcm_arrays.append(audio.cpu().numpy().squeeze())

            combined = np.concatenate(pcm_arrays) if pcm_arrays else np.zeros(0, dtype=np.float32)
            wav_bytes = self._float_to_wav_bytes(combined, sr)
            return TTSResult(
                audio_bytes=wav_bytes,
                language=lang,
                provider="indic_parler_local",
                model_id=model_id,
                sample_rate=sr,
                chunks_synthesized=len(chunks),
                latency_ms=int((time.perf_counter() - started) * 1000),
                available=True,
            )
        except Exception as exc:
            logger.warning("Indic Parler-TTS synthesis failed: %s", exc)
            return TTSResult(
                language=lang,
                provider="text_only_fallback",
                model_id=model_id,
                latency_ms=int((time.perf_counter() - started) * 1000),
                detail="Speech synthesis failed; displaying text response.",
            )

    def _run_indic_f5(self, chunks: list[str], lang: str, started: float) -> TTSResult:
        settings = get_settings()
        model_id = settings.TTS_INDIC_F5_MODEL
        if lang == "en":
            return TTSResult(
                language=lang,
                provider="text_only_fallback",
                model_id=model_id,
                detail="IndicF5 supports Indic languages (Bengali/Hindi); English audio skipped.",
            )
        cache_key = f"indicf5:{model_id}"
        if cache_key in self._failed_keys:
            return TTSResult(language=lang, provider="text_only_fallback", model_id=model_id, detail="IndicF5 unavailable.")

        model = self._models.get(cache_key)
        if model is None:
            with self._lock:
                model = self._models.get(cache_key)
                if model is None:
                    try:
                        from transformers import AutoModel

                        model = AutoModel.from_pretrained(model_id, trust_remote_code=True)
                        self._models[cache_key] = model
                    except Exception as exc:
                        logger.info("IndicF5 unavailable (%s): %s", model_id, exc)
                        self._failed_keys.add(cache_key)
                        return TTSResult(
                            language=lang,
                            provider="text_only_fallback",
                            model_id=model_id,
                            latency_ms=int((time.perf_counter() - started) * 1000),
                            detail="IndicF5 model is not available on this server.",
                        )

        return TTSResult(
            language=lang,
            provider="text_only_fallback",
            model_id=model_id,
            latency_ms=int((time.perf_counter() - started) * 1000),
            detail="IndicF5 requires a reference speaker WAV prompt; configure Indic Parler-TTS for zero-prompt speech.",
        )

    def _run_mms_vits(self, chunks: list[str], lang: str, started: float) -> TTSResult:
        model_id = _MMS_VITS_MODELS.get(lang, _MMS_VITS_MODELS["en"])
        cache_key = f"mms:{model_id}"
        if cache_key in self._failed_keys:
            return TTSResult(language=lang, provider="text_only_fallback", model_id=model_id, detail="MMS-TTS unavailable.")

        bundle = self._models.get(cache_key)
        if bundle is None:
            with self._lock:
                bundle = self._models.get(cache_key)
                if bundle is None:
                    try:
                        import torch
                        from transformers import AutoTokenizer, VitsModel

                        device = "cuda" if torch.cuda.is_available() else "cpu"
                        model = VitsModel.from_pretrained(model_id).to(device)
                        tok = AutoTokenizer.from_pretrained(model_id)
                        bundle = (model, tok, device)
                        self._models[cache_key] = bundle
                    except Exception as exc:
                        logger.info("MMS-TTS unavailable (%s): %s", model_id, exc)
                        self._failed_keys.add(cache_key)
                        return TTSResult(
                            language=lang,
                            provider="text_only_fallback",
                            model_id=model_id,
                            latency_ms=int((time.perf_counter() - started) * 1000),
                            detail="MMS-TTS model is not available on this server.",
                        )

        try:
            import numpy as np
            import torch

            model, tok, device = bundle
            sr = int(getattr(model.config, "sampling_rate", 16000))
            pcm_arrays: list[np.ndarray] = []
            with torch.no_grad():
                for chunk in chunks:
                    inputs = tok(chunk, return_tensors="pt").to(device)
                    waveform = model(**inputs).waveform
                    pcm_arrays.append(waveform.cpu().numpy().squeeze())

            combined = np.concatenate(pcm_arrays) if pcm_arrays else np.zeros(0, dtype=np.float32)
            wav_bytes = self._float_to_wav_bytes(combined, sr)
            return TTSResult(
                audio_bytes=wav_bytes,
                language=lang,
                provider="mms_vits_local",
                model_id=model_id,
                sample_rate=sr,
                chunks_synthesized=len(chunks),
                latency_ms=int((time.perf_counter() - started) * 1000),
                available=True,
            )
        except Exception as exc:
            logger.warning("MMS-TTS synthesis failed: %s", exc)
            return TTSResult(
                language=lang,
                provider="text_only_fallback",
                model_id=model_id,
                latency_ms=int((time.perf_counter() - started) * 1000),
                detail="Speech synthesis failed; displaying text response.",
            )

    @staticmethod
    def _chunk_text(text: str, max_chars: int) -> list[str]:
        """Split long responses on sentence boundaries ('.', '!', '?', '।') into bounded chunks."""
        sentences = [s.strip() for s in re.split(r"(?<=[.!?।])\s+", text) if s.strip()]
        if not sentences:
            return [text[:max_chars]]

        chunks: list[str] = []
        current = ""
        for sent in sentences:
            if len(sent) > max_chars:
                if current:
                    chunks.append(current)
                    current = ""
                for i in range(0, len(sent), max_chars):
                    chunks.append(sent[i : i + max_chars].strip())
                continue
            candidate = f"{current} {sent}".strip() if current else sent
            if len(candidate) <= max_chars:
                current = candidate
            else:
                chunks.append(current)
                current = sent
        if current:
            chunks.append(current)
        return chunks

    @staticmethod
    def _float_to_wav_bytes(samples: Any, sample_rate: int) -> bytes:
        import numpy as np

        arr = np.asarray(samples, dtype=np.float32)
        if arr.size == 0:
            return b""
        clipped = np.clip(arr, -1.0, 1.0)
        pcm16 = (clipped * 32767.0).astype(np.int16)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sample_rate)
            wf.writeframes(pcm16.tobytes())
        return buf.getvalue()

    def reset_failures(self) -> None:
        with self._lock:
            self._failed_keys.clear()
