/// <reference types="vitest/config" />
import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      // En dev, aucun service worker : il masquerait les modules Vite et
      // l'API de dev. Un SW résiduel est désinscrit au démarrage (main.tsx).
      devOptions: { enabled: false },
      workbox: {
        // Met à jour le SW dès qu'une nouvelle version est détectée
        skipWaiting: true,
        clientsClaim: true,
        // Purge les caches des anciennes versions du SW
        cleanupOutdatedCaches: true,
        // Le repli SPA ne doit JAMAIS servir index.html à la place d'un
        // fichier ou d'un appel API/WebSocket.
        navigateFallbackDenylist: [/^\/api/, /^\/app/, /^\/assets/],
      },
      manifest: {
        name: "Relais Diaspora",
        short_name: "Relais",
        description: "Confiez une mission au pays, en toute confiance.",
        theme_color: "#9A4B2B",
        background_color: "#F8FAFC",
        display: "standalone",
        lang: "fr",
        start_url: "/",
        scope: "/",
        icons: [
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],

  test: {
    environment: "jsdom",
    // Les specs Playwright (e2e/) ont leur propre runner.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },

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
