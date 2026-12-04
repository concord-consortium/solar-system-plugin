import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
export default defineConfig({
  base: "./", plugins: [react()], build: { outDir: "dist-mock" },
  resolve: { alias: { "@concord-consortium/codap-plugin-api": path.resolve(__dirname, "src/mock/codapMock.ts") } }
});
