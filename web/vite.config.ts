import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 결과물은 저장소의 v2/ 폴더로 나가고, GitHub Pages의 /withim/v2/ 에서 열린다 (상대 경로라 어느 주소에서도 동작)
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { outDir: "../v2", emptyOutDir: true, chunkSizeWarningLimit: 1500, sourcemap: false },
});
