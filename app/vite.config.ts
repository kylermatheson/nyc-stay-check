import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" keeps the build portable to any static host path (GitHub Pages, Netlify).
export default defineConfig({
  base: "./",
  plugins: [react()],
});
