import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: '../../apps/server/openapi.json',
  output: 'src/generated',
  plugins: ['@hey-api/client-fetch', '@hey-api/typescript', '@hey-api/sdk'],
  logs: { file: false },
});
