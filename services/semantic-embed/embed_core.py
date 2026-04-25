"""
Shared MiniLM L6 v2 embeddings (384-d, L2-normalized).
doc_text must match scripts/embed-agents.mjs docText() exactly.
"""
from __future__ import annotations

import math
from typing import Any, Sequence

from sentence_transformers import SentenceTransformer

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIM = 384

_model: SentenceTransformer | None = None


def get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        _model = SentenceTransformer(MODEL_NAME)
    return _model


def doc_text(row: dict[str, Any], tags: Sequence[str]) -> str:
    """Mirror scripts/embed-agents.mjs docText(row, tags)."""
    tag_line = f" Tags: {', '.join(tags)}." if tags else ""
    s = f"{row['name']}. {row['skill']}. Category {row['category']}. {row['description']}{tag_line}"
    return s[:8000]


def encode_text(text: str) -> list[float]:
    """Single query or doc string -> 384 floats, L2-normalized (SentenceTransformer default)."""
    raw = (text or "").strip() or " "
    model = get_model()
    vec = model.encode(raw, normalize_embeddings=True, convert_to_numpy=True)
    out = [float(x) for x in vec.flatten().tolist()]
    if len(out) != EMBEDDING_DIM:
        raise ValueError(f"expected dim {EMBEDDING_DIM}, got {len(out)}")
    return out


def encode_batch(texts: list[str]) -> list[list[float]]:
    """Batch encode; each string trimmed; empty -> single space (matches browser)."""
    cleaned = [(t or "").strip() or " " for t in texts]
    model = get_model()
    bs = min(32, max(1, len(cleaned)))
    mat = model.encode(cleaned, normalize_embeddings=True, convert_to_numpy=True, batch_size=bs)
    rows: list[list[float]] = []
    for i in range(mat.shape[0]):
        row = [float(x) for x in mat[i].tolist()]
        if len(row) != EMBEDDING_DIM:
            raise ValueError(f"expected dim {EMBEDDING_DIM}, got {len(row)}")
        rows.append(row)
    return rows


def vector_to_pg_literal(values: Sequence[float]) -> str:
    """Match src/lib/embeddings/vectorString.ts vectorToPgString."""
    parts = [str(float(x)) if math.isfinite(float(x)) else "0" for x in values]
    return "[" + ",".join(parts) + "]"
