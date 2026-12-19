import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Split big third-party libraries into their own cacheable chunks.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('recharts') || id.includes('d3-') || id.includes('victory-vendor')) return 'charts';
          if (id.includes('leaflet')) return 'map';
          if (id.includes('html5-qrcode') || id.includes('qrcode')) return 'qr';
          if (/[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) return 'react';
          return 'vendor';
        },
      },
    },
  },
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
