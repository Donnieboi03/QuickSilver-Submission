// In-browser ONNX/WASM (`@xenova/transformers`) was unreliable in Vite's
// dev bundler ("Cannot read properties of undefined (reading 'registerBackend')")
// and forced a 25MB model download on first query. We now proxy embeddings
// through the `semantic-gateway` edge function, which runs the same MiniLM
// model server-side. Identical 384-d output, no client weights, ~200-500ms.
//
// We single-flight identical concurrent queries and cache the last 32 results
// so repeated keystrokes don't thrash the network.

import { supabase } from "@/integrations/supabase/client";
import { EMBEDDING_DIM } from "./constants";

const cache = new Map<string, number[]>();
const inflight = new Map<string, Promise<number[]>>();
const MAX_CACHE = 32;

function rememberCache(key: string, value: number[]) {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_CACHE) {
    const oldest = cache.keys().next().value as string | undefined;
    if (oldest) cache.delete(oldest);
  }
}

async function fetchEmbedding(text: string): Promise<number[]> {
  const { data, error } = await supabase.functions.invoke("semantic-gateway", {
    body: { mode: "embed", text },
  });
  if (error) throw new Error(error.message ?? "embed_failed");
  if (!data?.ok || !Array.isArray(data.embedding)) {
    throw new Error(data?.reason ?? "embed_invalid_response");
  }
  if (data.embedding.length !== EMBEDDING_DIM) {
    throw new Error(`Expected ${EMBEDDING_DIM}-d embedding, got ${data.embedding.length}`);
  }
  return data.embedding as number[];
}

/** Mean-pooled L2-normalized 384-d embedding via the semantic-gateway edge function. */
export async function embedQuery(text: string): Promise<number[]> {
  const key = text.trim();
  if (!key) return Array(EMBEDDING_DIM).fill(0);
  const cached = cache.get(key);
  if (cached) return cached;
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = fetchEmbedding(key)
    .then((vec) => {
      rememberCache(key, vec);
      return vec;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}
