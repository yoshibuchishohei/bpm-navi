import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 画面のソースは web/、ビルド結果は web/dist（server.js がここを配信する）
export default defineConfig({
  root: "web",
  plugins: [react()],
  build: { outDir: "dist", emptyOutDir: true },
  server: {
    port: 5173,
    // 開発中（npm run dev）は API を server.js（npm start）に転送する
    proxy: { "/api": "http://localhost:3000" },
  },
});
