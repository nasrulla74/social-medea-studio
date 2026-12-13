import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';

import {
  developmentCSP,
  productionCSP,
} from './config/security/csp.ts';

export default defineConfig(({ command }) => ({
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },

  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },

  plugins: [
    {
      name: 'social-medea-content-security-policy',

      transformIndexHtml: {
        order: 'pre',

        handler() {
          const policy = command === 'serve'
            ? developmentCSP
            : productionCSP;

          return [
            {
              tag: 'meta',
              attrs: {
                'http-equiv': 'Content-Security-Policy',
                content: policy,
              },
              injectTo: 'head-prepend',
            },
          ];
        },
      },
    },

    react(),
    tailwindcss(),

    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          build: {
            // Keep ssh2 and its optional native modules out of the Vite bundle.
            rolldownOptions: { external: ['ssh2','electron-updater'] },
          },
        },
      },

      preload: {
        input: path.join(import.meta.dirname, 'electron/preload.ts'),
      },
    }),
  ],
}));
