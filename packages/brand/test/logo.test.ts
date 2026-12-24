import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  COLOURS,
  drawings,
  LOGO,
  master,
  type Picture,
  pixelHeight,
  readyPictures,
  SHAPES,
  type Shape,
} from '../src/logo.ts';

/** The six shapes as the owner approved them (D-017). A new shape is the owner's decision, not a repair. */
const APPROVED = '159920a7aa3cd6378621101ea0b85770d47d2a66c7f09bb9646a34647fcc7d2c';

const REDRAW = 'Run `pnpm --filter @nawaina/brand draw`, look at the pictures, then commit them.';
const names = (folder: string, ending: string) =>
  readdirSync(`${LOGO}${folder}`)
    .map((file) => file.replace(ending, ''))
    .sort();

describe('the logo', () => {
  it('has the shapes the owner approved', () => {
    const shapes = (Object.keys(SHAPES) as Shape[]).map(master).join('').replaceAll('\r\n', '\n');
    expect(createHash('sha256').update(shapes).digest('hex')).toBe(APPROVED);
  });

  it('is the same drawing in every SVG', () => {
    expect(names('svg', '.svg'), REDRAW).toEqual([...drawings().keys()].sort());
    for (const [name, { svg }] of drawings()) {
      expect(
        readFileSync(`${LOGO}svg/${name}.svg`, 'utf8').replaceAll('\r\n', '\n'),
        `${name}. ${REDRAW}`,
      ).toBe(svg);
    }
  });

  it('uses only the colours of the brand (D-015)', () => {
    const used = [...drawings().values(), ...readyPictures().values()].flatMap(
      ({ svg }) => svg.match(/#[0-9a-f]{3,8}\b/gi) ?? [],
    );
    expect([...new Set(used)].sort()).toEqual(Object.values(COLOURS).sort());
  });

  it.each<[string, () => Map<string, Picture>]>([
    ['png', drawings],
    ['ready', readyPictures],
  ])('has every picture in %s, in its size', (folder, pictures) => {
    expect(names(folder, '.png'), REDRAW).toEqual([...pictures().keys()].sort());
    for (const [name, picture] of pictures()) {
      const header = readFileSync(`${LOGO}${folder}/${name}.png`);
      expect([header.readUInt32BE(16), header.readUInt32BE(20)], `${name}. ${REDRAW}`).toEqual([
        picture.pixels,
        pixelHeight(picture),
      ]);
    }
  });
});
