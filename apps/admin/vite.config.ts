import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webApplication } from '@nawaina/web/vite';

export default webApplication('ADMIN_PORT', [
  fileURLToPath(new URL('LICENSE.txt', import.meta.resolve('maplibre-gl/package.json'))),
  // Its package has no licence file, so this one is from its repository.
  resolve(import.meta.dirname, 'licences/pmtiles.txt'),
]);
