"""
FastAPI: POST /v1/embed, GET /health
Env:
  SEMANTIC_EMBED_API_KEY — optional; if set, require Authorization: Bearer <key>
  SEMANTIC_EMBED_CORS_ORIGINS — comma-separated origins (default localhost:8080)
"""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from embed_core import EMBEDDING_DIM, encode_text, get_model


@asynccontextmanager
async def lifespan(_app: FastAPI):
    get_model()
    yield


def _cors_origins() -> list[str]:
    raw = os.environ.get(
        "SEMANTIC_EMBED_CORS_ORIGINS",
        "http://localhost:8080,http://127.0.0.1:8080",
    )
    return [o.strip() for o in raw.split(",") if o.strip()]


app = FastAPI(title="QuickSilver semantic-embed", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class EmbedRequest(BaseModel):
    text: str = Field(default="", description="Query or doc text to embed")


class EmbedResponse(BaseModel):
    embedding: list[float]
    dim: int = EMBEDDING_DIM


@app.get("/health")
def health() -> dict:
    get_model()
    return {"ok": True, "model": "sentence-transformers/all-MiniLM-L6-v2", "dim": EMBEDDING_DIM}


@app.post("/v1/embed", response_model=EmbedResponse)
def embed(body: EmbedRequest, request: Request) -> EmbedResponse:
    expected = os.environ.get("SEMANTIC_EMBED_API_KEY", "").strip()
    if expected:
        auth = request.headers.get("authorization") or ""
        if auth != f"Bearer {expected}":
            raise HTTPException(status_code=401, detail="unauthorized")
    emb = encode_text(body.text)
    return EmbedResponse(embedding=emb, dim=len(emb))
