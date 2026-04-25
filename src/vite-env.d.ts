/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  /** When set, paid x402 flows use the Node invoker (402 → sign → retry) instead of the Edge-only POST. */
  readonly VITE_X402_INVOKER_URL?: string;
  /** Wallet provider mode: circle_backed (default) or simulated */
  readonly VITE_WALLET_PROVIDER?: string;
  /** When set, discovery uses Python semantic-embed HTTP API instead of in-browser MiniLM. */
  readonly VITE_SEMANTIC_EMBED_URL?: string;
  /**
   * Optional Bearer for Python API (exposed in client bundle — local dev only).
   * Match server env SEMANTIC_EMBED_API_KEY when set.
   */
  readonly VITE_SEMANTIC_EMBED_API_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
