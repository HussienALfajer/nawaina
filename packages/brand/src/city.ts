// The city behind the sign-in, from the approved drawing (D-052): two rows of houses, 800 wide and 200
// high, that pass one after another without an end. The castle of Aleppo and a mosque are in the far one.
import { linesOf, type Shape } from './shapes.ts';

export const CITY = { width: 800, height: 200 };

const house = (x: number, width: number, height: number) => `M${x} 200v-${height}h${width}v${height}z`;
const tree = (x: number, height: number) =>
  `M${x} 200q-13-${height * 0.5} 0-${height}q13 ${height * 0.5} 0 ${height}z`;
const shape = (...parts: string[]): Shape => {
  const path = parts.join('');
  return { path, lines: linesOf(path) };
};

export const farCity = (): Shape =>
  shape(
    'M40 200L110 118H330L400 200z',
    'M118 120V96h12v8h12v-8h12v8h12v-8h12v8h20V70h44v34h20v-8h12v8h12v-8h12v8h12v-8h12v24z',
    house(470, 60, 64),
    house(540, 44, 92),
    'M640 200V96h30v104zM636 96h38l-19-26z',
    'M684 200v-52a44 44 0 0 1 88 0v52z',
    'M726 106v-14h4v14z',
  );

export const nearCity = (): Shape =>
  shape(
    house(10, 54, 44),
    house(70, 38, 66),
    tree(135, 74),
    tree(160, 56),
    house(200, 70, 38),
    house(276, 36, 58),
    tree(345, 82),
    house(390, 58, 50),
    tree(478, 64),
    tree(500, 84),
    house(540, 80, 40),
    house(626, 42, 62),
    tree(700, 70),
    house(735, 50, 46),
  );
