import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In local dev, /api is proxied to the Spring Boot app on :8080.
// In AWS, the frontend and API are served from the same origin, so no proxy is used.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:8080",
    },
  },
});
