"""
Fine-tune a multilingual Hugging Face classifier (IndicBERTv2 / XLM-RoBERTa) on CivicFix data.

Usage:
    cd D:\\CivicFix\\backend
    .\\.venv\\Scripts\\python scripts\\train_hf_classifier.py --data app\\tests\\nlp_eval_dataset.json
"""

import argparse
import json
from pathlib import Path

from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
import torch
from torch.utils.data import Dataset
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    Trainer,
    TrainingArguments,
)

CATEGORIES = [
    "road-damage",
    "garbage-and-waste",
    "streetlight-problems",
    "water-leakage",
    "drainage-problems",
    "public-infrastructure",
    "sanitation",
    "other",
]
LABEL2ID = {label: idx for idx, label in enumerate(CATEGORIES)}
ID2LABEL = {idx: label for idx, label in enumerate(CATEGORIES)}


class CivicTextDataset(Dataset):
    def __init__(self, encodings, labels: list[int]) -> None:
        self.encodings = encodings
        self.labels = labels

    def __len__(self) -> int:
        return len(self.labels)

    def __getitem__(self, idx: int):
        item = {k: torch.tensor(v[idx]) for k, v in self.encodings.items()}
        item["labels"] = torch.tensor(self.labels[idx], dtype=torch.long)
        return item


def compute_metrics(eval_pred):
    logits, labels = eval_pred
    preds = logits.argmax(axis=-1)
    return {
        "accuracy": round(float(accuracy_score(labels, preds)), 4),
        "macro_f1": round(float(f1_score(labels, preds, average="macro", zero_division=0)), 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fine-tune CivicFix multilingual HF classifier")
    parser.add_argument("--data", default="app/tests/nlp_eval_dataset.json", help="Path to labelled JSON")
    parser.add_argument("--base-model", default="ai4bharat/IndicBERTv2-MLM-only")
    parser.add_argument("--output-dir", default="models/civicfix-classifier")
    parser.add_argument("--epochs", type=int, default=4)
    parser.add_argument("--batch-size", type=int, default=8)
    args = parser.parse_args()

    records = json.loads(Path(args.data).read_text(encoding="utf-8"))
    texts = [r["text"] for r in records]
    labels = [LABEL2ID[r["expected_category"]] for r in records]

    train_texts, val_texts, train_labels, val_labels = train_test_split(
        texts, labels, test_size=0.2, random_state=42, stratify=labels
    )

    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    train_enc = tokenizer(train_texts, truncation=True, padding=True, max_length=128)
    val_enc = tokenizer(val_texts, truncation=True, padding=True, max_length=128)

    model = AutoModelForSequenceClassification.from_pretrained(
        args.base_model,
        num_labels=len(CATEGORIES),
        id2label=ID2LABEL,
        label2id=LABEL2ID,
    )

    training_args = TrainingArguments(
        output_dir=args.output_dir,
        eval_strategy="epoch",
        save_strategy="epoch",
        save_total_limit=1,
        learning_rate=5e-5,
        weight_decay=0.01,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size,
        num_train_epochs=args.epochs,
        load_best_model_at_end=True,
        metric_for_best_model="eval_accuracy",
        logging_steps=10,
        report_to="none",
    )

    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=CivicTextDataset(train_enc, train_labels),
        eval_dataset=CivicTextDataset(val_enc, val_labels),
        processing_class=tokenizer,
        compute_metrics=compute_metrics,
    )
    trainer.train()
    metrics = trainer.evaluate()
    print("Evaluation metrics:", metrics)

    trainer.save_model(args.output_dir)
    tokenizer.save_pretrained(args.output_dir)
    print(f"Saved fine-tuned CivicFix classifier to {args.output_dir}")


if __name__ == "__main__":
    main()
