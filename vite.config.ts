import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Static build for GitHub Pages (https://johnofgordon7.github.io/rollout-tracker/).
// base "./" keeps every asset URL relative, and the app uses hash routing, so deep links work under any sub-path.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  root: path.resolve(import.meta.dirname, "client"),
  base: "./",
  build: {
    outDir: path.resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, "client", "index.html"),
        "auth-redirect": path.resolve(import.meta.dirname, "client", "auth-redirect.html"),
      },
    },
  },
  server: { fs: { strict: true, deny: ["**/.*"] } },
});
