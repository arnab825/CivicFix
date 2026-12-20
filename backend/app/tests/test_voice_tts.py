import base64
import io
import os
import struct
import wave
from unittest.mock import patch

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_civicfix.db")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-key-for-pytest-only")

from fastapi.testclient import TestClient

from app.main import app
from app.services.voice.tts_service import TTSResult, TextToSpeechService

client = TestClient(app)


def _sample_wav_bytes() -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(struct.pack("<100h", *([0] * 100)))
    return buf.getvalue()


def test_tts_sentence_chunking_en_bn_hi():
    svc = TextToSpeechService()
    en_chunks = svc._chunk_text(
        "Open Report Issue. Select road damage on the map! Then submit your photo?",
        max_chars=45,
    )
    assert len(en_chunks) >= 2
    assert all(len(c) <= 45 for c in en_chunks)

    bn_chunks = svc._chunk_text(
        "প্রথমে রিপোর্ট পেজে যান। তারপর ম্যাপে অবস্থান পিন করুন। শেষে সাবমিট করুন।",
        max_chars=45,
    )
    assert len(bn_chunks) >= 2


def test_tts_lru_cache_avoids_duplicate_synthesis():
    svc = TextToSpeechService()
    wav = _sample_wav_bytes()
    calls = 0

    def fake_synth(chunks, lang, started):
        nonlocal calls
        calls += 1
        return TTSResult(
            audio_bytes=wav,
            language=lang,
            provider="indic_parler_local",
            model_id="ai4bharat/indic-parler-tts",
            sample_rate=16000,
            chunks_synthesized=len(chunks),
            available=True,
        )

    with patch.object(svc, "_synthesize_chunks", side_effect=fake_synth):
        first = svc.synthesize("Your report is in progress.", language="en")
        second = svc.synthesize("Your report is in progress.", language="en")

    assert first.available is True
    assert first.cache_hit is False
    assert second.available is True
    assert second.cache_hit is True
    assert calls == 1


def test_tts_unavailable_model_graceful_text_fallback():
    svc = TextToSpeechService()
    svc._failed_keys.add("parler:ai4bharat/indic-parler-tts")
    res = svc.synthesize("রাস্তার বাতি জ্বলছে না", language="bn")
    assert res.available is False
    assert res.provider == "text_only_fallback"
    assert res.detail


def test_tts_synthesize_endpoint_success_and_fallback():
    wav = _sample_wav_bytes()
    mock_ok = TTSResult(
        audio_bytes=wav,
        language="hi",
        provider="indic_parler_local",
        model_id="ai4bharat/indic-parler-tts",
        sample_rate=16000,
        chunks_synthesized=1,
        available=True,
    )
    with patch("app.api.v1.ml.tts_service.synthesize", return_value=mock_ok):
        resp = client.post(
            "/api/v1/ml/voice/synthesize",
            json={"text": "आपकी रिपोर्ट प्राप्त हो गई है।", "language": "auto"},
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["available"] is True
    assert body["language"] == "hi"
    assert base64.b64decode(body["audio_base64"]) == wav

    mock_down = TTSResult(
        available=False,
        language="en",
        provider="text_only_fallback",
        detail="Local TTS model is not installed on this server.",
    )
    with patch("app.api.v1.ml.tts_service.synthesize", return_value=mock_down):
        resp_fb = client.post(
            "/api/v1/ml/voice/synthesize",
            json={"text": "Hello", "language": "en"},
        )
    assert resp_fb.status_code == 200
    assert resp_fb.json()["available"] is False
    assert resp_fb.json()["audio_base64"] is None
