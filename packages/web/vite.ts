import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { colours } from '@nawaina/brand/look';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, type UserConfig } from 'vite';

const texts = (): Record<string, string> =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, 'src/texts.ar.json'), 'utf8'));

/** The page before its script runs takes its texts from the same place: `{opening}` in index.html. */
const textsInPage = (): Plugin => ({
  name: 'nawaina-texts',
  transformIndexHtml(html) {
    const all = texts();
    return html.replace(/\{([\w-]+)\}/g, (_, id) => {
      if (typeof all[id] !== 'string')
        throw new Error(`index.html asks for the text "${id}", which does not exist`);
      return all[id];
    });
  },
});

/** The browser's own parts of the screen, the bar with the address among them, by day and by night. */
const colourOfBrowser = (): Plugin => ({
  name: 'nawaina-colour-of-browser',
  transformIndexHtml: () => [
    // Known before the styles have arrived, so that nothing flashes white at night.
    { tag: 'meta', attrs: { name: 'color-scheme', content: 'light dark' } },
    ...(['day', 'night'] as const).map((time) => ({
      tag: 'meta',
      attrs: {
        name: 'theme-color',
        media: `(prefers-color-scheme: ${time === 'day' ? 'light' : 'dark'})`,
        content: colours.ground[time],
      },
    })),
  ],
});

const LICENCES = 'licences.html';

/** A page with the licence of the font and the credit of the icons. Both ask to go where the files go. */
function licencePage(): string {
  const read = (file: string) =>
    readFileSync(fileURLToPath(import.meta.resolve(`@nawaina/brand/${file}`)), 'utf8')
      .trim()
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;');
  const { licences, brand } = texts();
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>${licences} | ${brand}</title>
    <style>
      body { max-inline-size: 45rem; margin-inline: auto; padding: 1.5rem; font-family: system-ui, sans-serif; }
      pre { white-space: pre-wrap; }
    </style>
  </head>
  <body>
    <h1>${licences}</h1>
    <p>${read('icons/CREDIT.ar.txt').replace('480 Design', '<bdi dir="ltr">480 Design</bdi>')}</p>
    <pre lang="en" dir="ltr">${read('font/OFL.txt')}</pre>
  </body>
</html>
`;
}

const licences = (): Plugin => ({
  name: 'nawaina-licences',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: LICENCES, source: licencePage() });
  },
  configureServer(server) {
    server.middlewares.use(`/${LICENCES}`, (_, response) => {
      response.setHeader('Content-Type', 'text/html; charset=utf-8').end(licencePage());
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
    plugins: [react(), textsInPage(), colourOfBrowser(), licences()],
    server: address,
    preview: address,
    // Each run of the check has a folder of its own (scripts/run.mjs).
    ...(BUILD_FOLDER && {
      build: { outDir: `${BUILD_FOLDER}/web` },
      cacheDir: `${BUILD_FOLDER}/vite`,
    }),
  });
}
