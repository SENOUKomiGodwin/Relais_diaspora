
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Relais Diaspora",
        short_name: "Relais",
        description: "Confiez une mission au pays, en toute confiance.",
        theme_color: "#9A4B2B",
        background_color: "#F8FAFC",
        display: "standalone",
        lang: "fr",
        icons: [],
      },
    }),
  ],

  server: {
    host: true,
    port: 5173,
    allowedHosts: [
      "trickily-manicotti-axis.ngrok-free.dev",
    ],
    proxy: {
      // En dev, les appels API et le WebSocket Laravel Echo passent par le
      // WAF local (même origine => pas de CORS, pas de config CORS côté API).
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: false,
      },
      "/app": {
        target: "ws://localhost:8080",
        ws: true,
      },
    },
  },
});
