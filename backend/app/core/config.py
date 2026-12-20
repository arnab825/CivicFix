from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    APP_NAME: str = "CivicFix API"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    DATABASE_URL: str = "sqlite:///./civicfix_dev.db"

    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_JWT_SECRET: str = ""
    SUPABASE_STORAGE_BUCKET: str = "issue-images"

    DEMO_MODE: bool = False

    # Optional SMTP Email Notifications
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "CivicFix <noreply@civicfix.demo>"

    # Optional Cloudinary Image Storage
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    # Optional Gemini AI
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-4-hydrogen"

    # Optional Hugging Face Multilingual NLP
    HF_API_TOKEN: str = ""
    HF_MODE: str = "hybrid"  # hybrid | inference_api | local
    HF_TIMEOUT_SECONDS: float = 8.0
    HF_LANG_DETECT_MODEL: str = "papluca/xlm-roberta-base-language-detection"
    HF_TRANSLATION_MODEL_BN_EN: str = "Helsinki-NLP/opus-mt-bn-en"
    HF_TRANSLATION_MODEL_HI_EN: str = "Helsinki-NLP/opus-mt-hi-en"
    HF_CLASSIFICATION_MODEL: str = "MoritzLaurer/mDeBERTa-v3-base-mnli-xnli"
    HF_EMBEDDING_MODEL: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
    HF_GRADIO_CLASSIFIER_URL: str = ""

    # Free & Open-Source Local Voice Assistant (STT / TTS)
    VOICE_ENABLED: bool = True
    STT_PROVIDER: str = "faster_whisper"  # faster_whisper | indic_conformer | disabled
    STT_WHISPER_MODEL: str = "small"
    STT_INDIC_CONFORMER_MODEL: str = "ai4bharat/indic-conformer-600m-multilingual"
    STT_DEVICE: str = "auto"  # auto | cpu | cuda
    STT_COMPUTE_TYPE: str = "int8"
    VOICE_MAX_AUDIO_BYTES: int = 5 * 1024 * 1024
    VOICE_MAX_DURATION_SECONDS: float = 45.0
    VOICE_TIMEOUT_SECONDS: float = 20.0
    TTS_PROVIDER: str = "indic_parler"  # indic_parler | indic_f5 | mms_vits | disabled
    TTS_INDIC_PARLER_MODEL: str = "ai4bharat/indic-parler-tts"
    TTS_INDIC_F5_MODEL: str = "ai4bharat/IndicF5"
    TTS_MAX_TEXT_CHARS: int = 800
    TTS_CHUNK_CHARS: int = 220
    TTS_CACHE_MAX_ITEMS: int = 64

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
