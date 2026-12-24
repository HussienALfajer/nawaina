import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, type UserConfig } from 'vite';

/** The page before its script runs takes its texts from the same place: `{opening}` in index.html. */
const texts = (): Plugin => ({
  name: 'nawaina-texts',
  transformIndexHtml(html) {
    const all = JSON.parse(readFileSync(resolve(import.meta.dirname, 'src/texts.ar.json'), 'utf8'));
    return html.replace(/\{([\w-]+)\}/g, (_, id) => {
      if (typeof all[id] !== 'string')
        throw new Error(`index.html asks for the text "${id}", which does not exist`);
      return all[id];
    });
  },
});

/** The configuration of a web application. `portSetting` is its name in .env. */
export function webApplication(portSetting: string): UserConfig {
  // The page and the API share one address, so no other website may call the API from a browser.
  const address = {
    // Only this computer. There is no sign-in yet (docs/specs/M0.2-skeleton.md).
    host: '127.0.0.1',
    port: Number(process.env[portSetting]) || undefined,
    strictPort: true,
    proxy: { '/v1': `http://127.0.0.1:${process.env.SERVER_PORT}` },
  };
  const { BUILD_FOLDER } = process.env;
  return defineConfig({
    plugins: [react(), texts()],
    server: address,
    preview: address,
    // Each run of the check has a folder of its own (scripts/run.mjs).
    ...(BUILD_FOLDER && {
      build: { outDir: `${BUILD_FOLDER}/web` },
      cacheDir: `${BUILD_FOLDER}/vite`,
    }),
  });
}
