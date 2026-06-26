import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 8501,
    host: "0.0.0.0",   // bind all interfaces — reachable from backend services
    strictPort: true,   // fail if 8501 is already taken, never silently remap
    proxy: {
      // Proxy API calls during local dev so no CORS issues
      "/api/findings": {
        target: process.env.VITE_ASSESSMENT_URL ?? "http://localhost:8082",
        rewrite: (path) => path.replace(/^\/api\/findings/, "/findings"),
        changeOrigin: true,
      },
      "/api/alerts": {
        target: process.env.VITE_ALERTING_URL ?? "http://localhost:8083",
        rewrite: (path) => path.replace(/^\/api\/alerts/, "/alerts"),
        changeOrigin: true,
      },
      "/api/health/assessment": {
        target: process.env.VITE_ASSESSMENT_URL ?? "http://localhost:8082",
        rewrite: () => "/health",
        changeOrigin: true,
      },
      "/api/health/alerting": {
        target: process.env.VITE_ALERTING_URL ?? "http://localhost:8083",
        rewrite: () => "/health",
        changeOrigin: true,
      },
    },
  },
});
