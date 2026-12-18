import hashlib
import logging
import math
import re

from app.core.config import get_settings
from app.services.nlp.model_registry import model_registry
from app.services.nlp.schemas import EmbeddingResult

logger = logging.getLogger("civicfix.nlp.embedding")

_EMBEDDING_DIM = 384

# Cross-lingual civic concept anchors so offline fallback preserves semantic alignment across en/bn/hi
_CROSS_LINGUAL_CONCEPTS: list[tuple[str, ...]] = [
    ("pothole", "road", "asphalt", "street", "broken", "গর্ত", "রাস্তা", "সড়ক", "ভাঙা", "सड़क", "गड्ढा", "टूटी", "sadak", "gaddha", "rasta"),
    ("garbage", "trash", "waste", "dump", "bin", "ময়লা", "আবর্জনা", "বর্জ্য", "कचरा", "कूड़ा", "गंदगी", "kachra", "moyla"),
    ("water", "pipe", "leak", "burst", "flood", "জল", "পানি", "পাইপ", "ফেটে", "पानी", "पाइप", "pani", "jol"),
    ("drain", "sewer", "clogged", "waterlogging", "নর্দমা", "ড্রেন", "জল জমে", "नाली", "नाला", "सीवर", "जलभराव", "nala"),
    ("streetlight", "light", "lamp", "dark", "বাতি", "লাইট", "অন্ধকার", "स्ट्रीटलाइट", "लाइट", "अंधेरा", "batti", "alo"),
    ("bench", "park", "railing", "shelter", "sidewalk", "পার্ক", "বেঞ্চ", "ফুটপাথ", "बेंच", "फुटपाथ"),
    ("toilet", "sanitation", "odor", "dirty", "টয়লেট", "দুর্গন্ধ", "নোংরা", "शौचालय", "बदबू", "गंदा"),
]


class MultilingualEmbeddingService:
    """Generates normalized 384-dim multilingual semantic embeddings."""

    def embed(self, text: str, translated_text: str | None = None) -> EmbeddingResult:
        source = (text or "").strip()
        if translated_text and translated_text.strip() and translated_text.strip() != source:
            # Combining original + English translation boosts cross-lingual alignment
            combined = f"{source} | {translated_text.strip()}"
        else:
            combined = source

        if not combined:
            return EmbeddingResult(
                vector=[0.0] * _EMBEDDING_DIM,
                dimensions=_EMBEDDING_DIM,
                provider="empty_fallback",
                fallback_used=True,
            )

        settings = get_settings()

        # 1. Hugging Face Inference API feature-extraction (paraphrase-multilingual-MiniLM-L12-v2)
        if model_registry.is_hf_api_configured():
            api_res = model_registry.post_inference_api(
                settings.HF_EMBEDDING_MODEL,
                {"inputs": combined[:1000]},
            )
            vec = self._parse_hf_embedding(api_res)
            if vec is not None:
                return EmbeddingResult(
                    vector=self.normalize(vec),
                    dimensions=len(vec),
                    provider="hf_inference_api",
                    model_id=settings.HF_EMBEDDING_MODEL,
                    fallback_used=False,
                )

        # 2. Optional local SentenceTransformer when HF_MODE == 'local'
        if settings.HF_MODE == "local":
            st_model = model_registry.get_local_pipeline(
                f"st:{settings.HF_EMBEDDING_MODEL}",
                lambda: self._load_local_st(settings.HF_EMBEDDING_MODEL),
            )
            if st_model is not None:
                try:
                    raw_vec = st_model.encode(combined[:1000], normalize_embeddings=True)
                    vec_list = [float(x) for x in raw_vec]
                    return EmbeddingResult(
                        vector=vec_list,
                        dimensions=len(vec_list),
                        provider="hf_local",
                        model_id=settings.HF_EMBEDDING_MODEL,
                        fallback_used=False,
                    )
                except Exception as exc:
                    logger.warning("Local SentenceTransformer failed: %s", exc)

        # 3. Deterministic cross-lingual concept + char-ngram projection fallback (384-dim)
        return EmbeddingResult(
            vector=self._concept_hash_embedding(combined),
            dimensions=_EMBEDDING_DIM,
            provider="cross_lingual_hash_fallback",
            model_id="civicfix-concept-hash-384",
            fallback_used=True,
        )

    @staticmethod
    def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
        if not vec_a or not vec_b or len(vec_a) != len(vec_b):
            return 0.0
        dot = sum(a * b for a, b in zip(vec_a, vec_b))
        norm_a = math.sqrt(sum(a * a for a in vec_a))
        norm_b = math.sqrt(sum(b * b for b in vec_b))
        if norm_a == 0.0 or norm_b == 0.0:
            return 0.0
        return max(0.0, min(1.0, dot / (norm_a * norm_b)))

    @staticmethod
    def normalize(vec: list[float]) -> list[float]:
        norm = math.sqrt(sum(v * v for v in vec))
        if norm == 0.0:
            return vec
        return [round(v / norm, 6) for v in vec]

    @staticmethod
    def _load_local_st(model_id: str):
        from sentence_transformers import SentenceTransformer

        return SentenceTransformer(model_id)

    @staticmethod
    def _parse_hf_embedding(raw: object) -> list[float] | None:
        if isinstance(raw, list) and raw:
            if isinstance(raw[0], (int, float)):
                return [float(x) for x in raw]
            if isinstance(raw[0], list) and raw[0] and isinstance(raw[0][0], (int, float)):
                # Mean-pool token embeddings
                dims = len(raw[0])
                pooled = [sum(tok[i] for tok in raw) / len(raw) for i in range(dims)]
                return pooled
        return None

    def _concept_hash_embedding(self, text: str) -> list[float]:
        vec = [0.0] * _EMBEDDING_DIM
        lowered = text.lower()

        # Strong weight on shared cross-lingual civic concepts (indices 0..63)
        for idx, terms in enumerate(_CROSS_LINGUAL_CONCEPTS):
            hits = sum(1 for term in terms if term in lowered)
            if hits > 0:
                base = (idx * 8) % 64
                for offset in range(6):
                    vec[base + offset] += 2.5 * min(hits, 3)

        # Character 3-grams and word tokens hashed into remaining dimensions (64..383)
        tokens = re.findall(r"\w+", lowered)
        for tok in tokens:
            h = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16)
            vec[64 + (h % (_EMBEDDING_DIM - 64))] += 1.0
            for i in range(max(0, len(tok) - 2)):
                tri = tok[i : i + 3]
                th = int(hashlib.md5(tri.encode("utf-8")).hexdigest(), 16)
                vec[64 + (th % (_EMBEDDING_DIM - 64))] += 0.35

        return self.normalize(vec)
