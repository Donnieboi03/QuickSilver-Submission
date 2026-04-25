import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
    // Proxies to Python `semantic-embed` when running `npm run semantic-embed` on 8099.
    // Use VITE_SEMANTIC_EMBED_URL=http://localhost:8080/api/semantic-embed in .env for same-origin embed calls during dev.
    proxy: {
      "/api/semantic-embed": {
        target: "http://127.0.0.1:8099",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api\/semantic-embed/, "") || "/",
      },
    },
  },
  plugins: [react()],
  optimizeDeps: {
    exclude: ["@xenova/transformers"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
});
