import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the built plugin be hosted from any folder (e.g. GitHub Pages).
export default defineConfig({ base: "./", plugins: [react()], server: { port: 5173, host: "localhost" } });
