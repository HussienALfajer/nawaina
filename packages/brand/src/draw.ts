// pnpm --filter @nawaina/brand draw
// Writes every file of the logo except the six black drawings it starts from and the two films.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { drawings, LOGO, type Picture, pixelHeight, readyPictures } from './logo.ts';

const all = drawings();
for (const [name, { svg }] of all) writeFileSync(`${LOGO}svg/${name}.svg`, svg);

const browser = await chromium.launch();
const page = await browser.newPage();

async function photograph(folder: string, pictures: Map<string, Picture>) {
  rmSync(`${LOGO}${folder}`, { recursive: true, force: true });
  mkdirSync(`${LOGO}${folder}`, { recursive: true });
  for (const [name, picture] of pictures) {
    const size = { width: picture.pixels, height: pixelHeight(picture) };
    await page.setViewportSize(size);
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:${size.width}px;height:${size.height}px}</style>${picture.svg}`,
    );
    await page.screenshot({ path: `${LOGO}${folder}/${name}.png`, omitBackground: true });
  }
}

await photograph('png', all);
await photograph('ready', readyPictures());
await browser.close();
console.log(`✓ ${all.size} drawings and ${readyPictures().size} ready pictures in packages/brand/logo`);
