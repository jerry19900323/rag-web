import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { chatTimeoutMs } from './src/utils/chatTimeout';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: true,
      port: Number(env.VITE_PORT || 3100),
      proxy: {
        '/api': {
          target: env.VITE_API_TARGET || 'http://localhost:8080',
          changeOrigin: true,
          timeout: chatTimeoutMs(env.VITE_CHAT_TIMEOUT_MS),
          proxyTimeout: chatTimeoutMs(env.VITE_CHAT_TIMEOUT_MS),
        },
      },
    },
  };
});
