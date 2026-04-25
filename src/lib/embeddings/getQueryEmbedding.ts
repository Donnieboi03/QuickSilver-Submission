import { EMBEDDING_DIM } from "./constants";
import { embedQuery } from "./queryEmbed";

/**
 * When VITE_SEMANTIC_EMBED_URL is set, embeddings are computed by the Python FastAPI service.
 * Otherwise uses in-browser @xenova/transformers (same model family).
 *
 * VITE_SEMANTIC_EMBED_API_KEY is optional; if set, sent as Bearer (exposed in client bundle—dev only).
 */
export async function getQueryEmbedding(text: string): Promise<number[]> {
  const base = (import.meta.env.VITE_SEMANTIC_EMBED_URL as string | undefined)?.trim();
  if (!base) {
    return embedQuery(text);
  }

  const url = `${base.replace(/\/$/, "")}/v1/embed`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const apiKey = (import.meta.env.VITE_SEMANTIC_EMBED_API_KEY as string | undefined)?.trim();
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const r = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({ text }),
  });

  if (!r.ok) {
    const body = await r.text().catch(() => "");
    throw new Error(`semantic-embed HTTP ${r.status}: ${body.slice(0, 200)}`);
  }

  const data = (await r.json()) as { embedding?: number[]; dim?: number };
  const emb = data.embedding;
  if (!Array.isArray(emb) || emb.length !== EMBEDDING_DIM) {
    throw new Error(`semantic-embed: expected ${EMBEDDING_DIM} dims, got ${emb?.length ?? 0}`);
  }
  return emb;
}
