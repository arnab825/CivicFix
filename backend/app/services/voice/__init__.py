from app.services.voice.audio_processing_service import PreparedAudioFile, VoiceAudioProcessingService
from app.services.voice.stt_service import SpeechToTextService, TranscriptionResult
from app.services.voice.tts_service import TTSResult, TextToSpeechService
from app.services.voice.voice_language_service import VoiceLanguageResult, VoiceLanguageService

audio_processing_service = VoiceAudioProcessingService()
stt_service = SpeechToTextService()
tts_service = TextToSpeechService()
voice_language_service = VoiceLanguageService()

__all__ = [
    "PreparedAudioFile",
    "SpeechToTextService",
    "TTSResult",
    "TextToSpeechService",
    "TranscriptionResult",
    "VoiceAudioProcessingService",
    "VoiceLanguageResult",
    "VoiceLanguageService",
    "audio_processing_service",
    "stt_service",
    "tts_service",
    "voice_language_service",
]
