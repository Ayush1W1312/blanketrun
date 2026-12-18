import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // host: true lets phones on the same Wi-Fi open the dev server.
    // Note: phone cameras (QR scanning) need HTTPS or localhost.
    host: true,
    // The app calls same-origin /api; Vite forwards it to the API. This works from
    // localhost, 127.0.0.1, the LAN IP and phones without any CORS setup.
    proxy: {
      '/api': { target: process.env.API_PROXY_TARGET || 'http://localhost:5000', changeOrigin: true },
    },
  },
});
