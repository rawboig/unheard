import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: resolve(projectRoot, "player-preview"),
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(projectRoot, "dist/player-preview"),
    emptyOutDir: true,
  },
  server: {
    host: "0.0.0.0",
    port: 4174,
    strictPort: true,
  },
});
