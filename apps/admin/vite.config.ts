import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page and the API share one address, so no other website may call the API from a browser.
const address = {
  // Only this computer. There is no sign-in yet (docs/specs/M0.2-skeleton.md).
  host: '127.0.0.1',
  port: Number(process.env.ADMIN_PORT ?? 3405),
  strictPort: true,
  proxy: { '/v1': `http://127.0.0.1:${process.env.SERVER_PORT ?? 3400}` },
};

export default defineConfig({
  plugins: [react()],
  server: address,
  preview: address,
});
