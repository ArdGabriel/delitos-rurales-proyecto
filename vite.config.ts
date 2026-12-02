import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // El proxy usa el mismo PORT del .env que el servidor; API_PORT lo pisa si hace falta.
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${env.API_PORT || env.PORT || 3001}`,
          changeOrigin: true,
        },
      },
    },
  };
});
