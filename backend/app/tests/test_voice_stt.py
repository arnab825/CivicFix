import io
import os
import struct
import wave
from pathlib import Path
from unittest.mock import patch

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_civicfix.db")
os.environ.setdefault("SUPABASE_JWT_SECRET", "test-jwt-secret-key-for-pytest-only")

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services.voice.stt_service import SpeechToTextService, TranscriptionResult
from app.services.voice.voice_language_service import VoiceLanguageService

client = TestClient(app)


def _make_wav_bytes(duration_seconds: float = 1.0, sample_rate: int = 16000) -> bytes:
    num_frames = int(duration_seconds * sample_rate)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack("<" + "h" * num_frames, *([0] * num_frames)))
    return buf.getvalue()


def test_voice_health_endpoint():
    resp = client.get("/api/v1/ml/voice/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["voice_enabled"] is True
    assert data["stt_provider"] in {"faster_whisper", "indic_conformer", "disabled"}
    assert data["max_audio_bytes"] > 0
    assert data["max_duration_seconds"] > 0


def test_voice_upload_validation_rejects_bad_inputs():
    # Empty file
    resp_empty = client.post(
        "/api/v1/ml/voice/transcribe",
        files={"file": ("empty.wav", b"", "audio/wav")},
    )
    assert resp_empty.status_code == 400

    # Unsupported extension
    resp_ext = client.post(
        "/api/v1/ml/voice/transcribe",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert resp_ext.status_code == 400

    # Oversized upload (> 5 MB)
    oversized = b"\x00" * (get_settings().VOICE_MAX_AUDIO_BYTES + 128)
    resp_big = client.post(
        "/api/v1/ml/voice/transcribe",
        files={"file": ("big.wav", oversized, "audio/wav")},
    )
    assert resp_big.status_code == 413

    # Exceeds max duration (50s WAV > 45s limit)
    long_wav = _make_wav_bytes(duration_seconds=50.0, sample_rate=8000)
    resp_long = client.post(
        "/api/v1/ml/voice/transcribe",
        files={"file": ("long.wav", long_wav, "audio/wav")},
    )
    assert resp_long.status_code == 400


def test_voice_language_service_multilingual_and_code_switched():
    svc = VoiceLanguageService()

    bn_res = svc.resolve_transcript_language("রাস্তায় বড় গর্ত হয়েছে", preferred_language="auto")
    assert bn_res.detected_language == "bn"
    assert bn_res.language_name == "Bengali"

    hi_res = svc.resolve_transcript_language("सड़क पर बड़ा गड्ढा है", preferred_language="auto")
    assert hi_res.detected_language == "hi"
    assert hi_res.language_name == "Hindi"

    hinglish_res = svc.resolve_transcript_language("sadak par bada gaddha hai", preferred_language="auto")
    assert hinglish_res.detected_language == "hi"
    assert hinglish_res.is_code_switched is True

    # Short ambiguous text falls back to ASR acoustic hint when text confidence is low
    asr_hint_res = svc.resolve_transcript_language("ok", preferred_language="auto", asr_detected_language="bn")
    assert asr_hint_res.detected_language == "bn"
    assert asr_hint_res.method == "asr_acoustic"


def test_stt_unavailable_model_graceful_fallback(tmp_path: Path):
    wav_file = tmp_path / "sample.wav"
    wav_file.write_bytes(_make_wav_bytes(0.5))

    svc = SpeechToTextService()
    with patch.object(svc, "_get_whisper_model", return_value=None):
        res = svc.transcribe(wav_file, preferred_language="en")
    assert res.available is False
    assert res.provider == "text_only_fallback"
    assert res.detail


def test_transcribe_endpoint_cleans_up_temp_file_and_returns_transcript():
    wav_bytes = _make_wav_bytes(1.0)
    captured_paths: list[Path] = []

    def fake_transcribe(path: Path, preferred_language: str | None = "auto", duration_hint: float | None = None):
        captured_paths.append(path)
        assert path.exists()
        return TranscriptionResult(
            transcript="রাস্তার বাতি জ্বলছে না",
            detected_language="bn",
            language_probability=0.94,
            duration_seconds=1.0,
            provider="faster_whisper_local",
            model_id="faster-whisper-small",
            latency_ms=120,
            available=True,
            fallback_used=False,
        )

    with patch("app.api.v1.ml.stt_service.transcribe", side_effect=fake_transcribe):
        resp = client.post(
            "/api/v1/ml/voice/transcribe",
            data={"preferred_language": "auto"},
            files={"file": ("clip.wav", wav_bytes, "audio/wav")},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["available"] is True
    assert body["transcript"] == "রাস্তার বাতি জ্বলছে না"
    assert body["detected_language"] == "bn"
    assert body["language_name"] == "Bengali"
    assert body["provider"] == "faster_whisper_local"
    assert len(captured_paths) == 1
    assert not captured_paths[0].exists()
