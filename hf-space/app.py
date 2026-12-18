import os
from pathlib import Path
import gradio as gr
from transformers import pipeline

try:
    import spaces

    _gpu_decorator = spaces.GPU
except ImportError:
    _gpu_decorator = lambda fn: fn

MODEL_PATH = os.getenv("CIVICFIX_MODEL_PATH", "./civicfix-classifier")
if MODEL_PATH.startswith(".") and not Path(MODEL_PATH).exists():
    MODEL_PATH = os.getenv("HF_FALLBACK_MODEL", "MoritzLaurer/mDeBERTa-v3-base-mnli-xnli")

classifier = pipeline("text-classification", model=MODEL_PATH, top_k=None)


@_gpu_decorator
def classify_issue(text: str) -> dict:
    cleaned = (text or "").strip()
    if not cleaned:
        return {"label": "other", "score": 0.2, "candidates": {}}

    results = classifier(cleaned[:512])
    items = results[0] if results and isinstance(results[0], list) else results
    if not items:
        return {"label": "other", "score": 0.2, "candidates": {}}

    candidates = {str(item["label"]): round(float(item["score"]), 4) for item in items}
    top = max(items, key=lambda x: float(x["score"]))
    return {
        "label": str(top["label"]),
        "score": round(float(top["score"]), 4),
        "candidates": candidates,
    }


demo = gr.Interface(
    fn=classify_issue,
    inputs=gr.Textbox(lines=3, placeholder="Describe a civic issue in English, Bengali, or Hindi..."),
    outputs=gr.JSON(label="Prediction"),
    title="CivicFix Multilingual Issue Classifier",
    description="Fine-tuned IndicBERTv2 classifier for English, Bengali, and Hindi civic complaints.",
    api_name="classify",
)

if __name__ == "__main__":
    demo.launch()
