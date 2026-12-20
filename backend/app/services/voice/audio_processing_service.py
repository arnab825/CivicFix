from dataclasses import dataclass
import logging
import os
from pathlib import Path
import tempfile
import wave

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

logger = logging.getLogger("civicfix.voice.audio")

ALLOWED_AUDIO_EXTENSIONS = {".wav", ".webm", ".ogg", ".oga", ".mp3", ".m4a", ".mp4", ".flac"}
ALLOWED_AUDIO_MIME_PREFIXES = (
    "audio/",
    "video/webm",  # Chrome MediaRecorder often tags audio-only WebM as video/webm
    "application/ogg",
)


@dataclass(frozen=True)
class PreparedAudioFile:
    path: Path
    size_bytes: int
    duration_seconds: float | None
    extension: str


class VoiceAudioProcessingService:
    """Validates uploaded citizen audio and manages ephemeral temp files without retaining recordings."""

    async def prepare_upload(self, file: UploadFile) -> PreparedAudioFile:
        settings = get_settings()
        filename = (file.filename or "recording.webm").strip()
        ext = Path(filename).suffix.lower() or ".webm"
        content_type = (file.content_type or "").split(";")[0].strip().lower()

        if ext not in ALLOWED_AUDIO_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported audio format '{ext}'. Allowed: WAV, WebM, OGG, MP3, M4A, FLAC.",
            )
        if content_type and not any(content_type.startswith(p) for p in ALLOWED_AUDIO_MIME_PREFIXES):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported audio MIME type '{content_type}'.",
            )

        raw = await file.read(settings.VOICE_MAX_AUDIO_BYTES + 1)
        if not raw:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Audio recording is empty.",
            )
        if len(raw) > settings.VOICE_MAX_AUDIO_BYTES:
            max_mb = round(settings.VOICE_MAX_AUDIO_BYTES / (1024 * 1024), 1)
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Audio file exceeds the {max_mb} MB limit.",
            )

        fd, tmp_name = tempfile.mkstemp(prefix="civicfix_voice_", suffix=ext)
        tmp_path = Path(tmp_name)
        try:
            with os.fdopen(fd, "wb") as handle:
                handle.write(raw)

            duration = self.probe_duration_seconds(tmp_path, ext)
            if duration is not None and duration > settings.VOICE_MAX_DURATION_SECONDS:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Audio recording ({duration:.1f}s) exceeds the "
                        f"{int(settings.VOICE_MAX_DURATION_SECONDS)}s maximum duration."
                    ),
                )
            return PreparedAudioFile(
                path=tmp_path,
                size_bytes=len(raw),
                duration_seconds=duration,
                extension=ext,
            )
        except Exception:
            self.cleanup(tmp_path)
            raise

    @staticmethod
    def probe_duration_seconds(path: Path, ext: str) -> float | None:
        """Read duration safely via stdlib wave or PyAV without shelling out to ffmpeg."""
        if ext == ".wav":
            try:
                with wave.open(str(path), "rb") as wf:
                    rate = wf.getframerate()
                    if rate > 0:
                        return round(wf.getnframes() / float(rate), 2)
            except Exception:
                pass
        try:
            import av  # bundled with faster-whisper

            with av.open(str(path)) as container:
                if container.duration is not None and container.duration > 0:
                    return round(float(container.duration) / 1_000_000.0, 2)
        except Exception as exc:
            logger.debug("Could not probe audio duration for %s: %s", path.name, exc)
        return None

    @staticmethod
    def cleanup(path: Path | None) -> None:
        if path is None:
            return
        try:
            if path.exists():
                path.unlink()
        except Exception as exc:
            logger.warning("Failed to delete temporary audio file %s: %s", path.name, exc)
