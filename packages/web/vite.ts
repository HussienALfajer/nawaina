import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { colours } from '@nawaina/brand/look';
import react from '@vitejs/plugin-react';
import { type Connect, defineConfig, type Plugin, type UserConfig } from 'vite';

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

/** Whoever chose light or dark on this device has it before anything is drawn. */
const lookChoice = () => readFileSync(resolve(import.meta.dirname, 'src/look-choice.js'), 'utf8');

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
        'data-look': time === 'day' ? 'light' : 'dark',
        media: `(prefers-color-scheme: ${time === 'day' ? 'light' : 'dark'})`,
        content: colours.ground[time],
      },
    })),
    { tag: 'script', children: lookChoice() },
  ],
});

const LICENCES = 'licences.html';

const fileOf = (name: string) => fileURLToPath(import.meta.resolve(`@nawaina/brand/${name}`));

/**
 * A page with the licence of the font and the credit of the icons, and the licences of the map where an
 * application has one (`ofMap`). All of them ask to go where the files go.
 */
function licencePage(font: string, ofMap: string[]): string {
  const readFrom = (file: string) =>
    readFileSync(file, 'utf8').trim().replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const read = (name: string) => readFrom(fileOf(name));
  const look = readFileSync(resolve(import.meta.dirname, 'src/look/look.generated.css'), 'utf8');
  const all = texts();
  const credit = read('icons/CREDIT.ar.txt')
    // A name that begins with a number is turned round inside an Arabic sentence.
    .replace('480 Design', '<bdi dir="ltr">480 Design</bdi>')
    .replace(/creativecommons\.org[^\s)]+/, '<a dir="ltr" href="https://$&">$&</a>');
  // Its lines are broken for a screen of 80 letters. A phone breaks them where it needs to.
  const licence = read('font/OFL.txt')
    .replace(/(?<![-\n])\n(?![-\n])/g, ' ')
    .replace(/-{9,}/g, '--------');
  return `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <script>${lookChoice()}</script>
    <title>${all.licences} | ${all.brand}</title>
    <style>
${look.replace(/url\("[^"]+"\)/, `url("${font}")`)}
      body { max-inline-size: 45rem; margin: 0 auto; padding: var(--space-edge); color: var(--ink); background: var(--ground); font: var(--type-text); overflow-wrap: anywhere; }
      h1 { margin: 0; font: var(--type-screen-title); }
      h2 { margin: var(--space-apart) 0 var(--space-tight); font: var(--type-strong); }
      p, pre { margin: 0; }
      a { display: inline-block; color: var(--link); }
      pre { white-space: pre-wrap; font: var(--type-small); }
    </style>
  </head>
  <body>
    <h1>${all.licences}</h1>
    <h2>${all.licenceOfIcons}</h2>
    <p>${credit}</p>
    <h2>${all.licenceOfFont}</h2>
    <pre lang="en" dir="ltr">${licence}</pre>
${ofMap.length ? `    <h2>${all.licenceOfMap}</h2>\n    <pre lang="en" dir="ltr">${ofMap.map(readFrom).join('\n\n--------\n\n')}</pre>` : ''}
  </body>
</html>
`;
}

const licences = (ofMap: string[]): Plugin => ({
  name: 'nawaina-licences',
  generateBundle(_, bundle) {
    // The file that the application has already loaded.
    const font = Object.keys(bundle).find((name) => name.endsWith('.woff2'));
    if (!font) throw new Error('The application has no font file any more, so its licence page has none');
    this.emitFile({ type: 'asset', fileName: LICENCES, source: licencePage(`/${font}`, ofMap) });
  },
  configureServer(server) {
    server.middlewares.use(`/${LICENCES}`, (_, response) => {
      const font = `/@fs/${fileOf('font/Alexandria.woff2').replaceAll('\\', '/')}`;
      response.setHeader('Content-Type', 'text/html; charset=utf-8').end(licencePage(font, ofMap));
    });
  },
});

/**
 * The page with every piece in every state (S-007), on the address of each application while it is
 * developed. No build has it: only the development server knows this plugin's address.
 */
const PIECES = resolve(import.meta.dirname, 'pieces/main.tsx').replaceAll('\\', '/');
const piecesPage = (): Plugin => ({
  name: 'nawaina-pieces',
  apply: 'serve',
  config: () => ({ optimizeDeps: { entries: ['index.html', PIECES] } }),
  configureServer(server) {
    server.middlewares.use('/pieces', async (request, response, next) => {
      try {
        const page = `<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>صفحة القطع | {brand}</title>
  </head>
  <body>
    <div id="root"><p class="opening">{opening}</p></div>
    <script type="module" src="/@fs/${PIECES}"></script>
  </body>
</html>
`;
        const html = await server.transformIndexHtml(request.originalUrl ?? '/pieces', page);
        response.setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (error) {
        next(error);
      }
    });
  },
});

/** For an application that shows the map (`@nawaina/web/map`). */
const LICENCES_OF_MAP = [
  fileURLToPath(new URL('LICENSE.txt', import.meta.resolve('maplibre-gl/package.json'))),
  // Its package has no licence file, so this one is from its repository.
  resolve(import.meta.dirname, 'licences/pmtiles.txt'),
];

/** A page of its own, below one address: `/r/anything` opens `r/index.html`. */
const pageBelow = (folder: string): Plugin => {
  const rewrite = (server: { middlewares: { use: (work: Connect.NextHandleFunction) => void } }) => {
    server.middlewares.use((request, _, next) => {
      const [path = '', query] = (request.url ?? '').split('?');
      if (path.startsWith(`/${folder}/`)) request.url = `/${folder}/index.html${query ? `?${query}` : ''}`;
      next();
    });
  };
  return { name: `nawaina-page-${folder}`, configureServer: rewrite, configurePreviewServer: rewrite };
};

type Options = {
  hasMap?: boolean;
  /** Folders with an index.html of their own, such as the one for a shared ride. */
  pages?: string[];
};
/** The configuration of a web application. `portSetting` is its name in .env. */
export function webApplication(
  portSetting: string,
  { hasMap = false, pages = [] }: Options = {},
): UserConfig {
  const licencesOfMap = hasMap ? LICENCES_OF_MAP : [];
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
    plugins: [
      react(),
      textsInPage(),
      colourOfBrowser(),
      licences(licencesOfMap),
      piecesPage(),
      ...pages.map(pageBelow),
    ],
    server: address,
    preview: address,
    // Each run of the check has a folder of its own (scripts/run.mjs).
    build: {
      ...(BUILD_FOLDER && { outDir: `${BUILD_FOLDER}/web` }),
      ...(pages.length > 0 && {
        rollupOptions: { input: ['index.html', ...pages.map((folder) => `${folder}/index.html`)] },
      }),
    },
    ...(BUILD_FOLDER && { cacheDir: `${BUILD_FOLDER}/vite` }),
  });
}
