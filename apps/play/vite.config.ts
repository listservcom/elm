import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// the lab's server runs beside Vite (pnpm dev); everything under /api goes to it
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": `http://localhost:${process.env.PLAY_PORT ?? 8787}` } },
});
