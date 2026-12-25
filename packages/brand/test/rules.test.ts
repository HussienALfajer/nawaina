import { describe, expect, it } from 'vitest';
import { contrast, writtenByHand } from '../src/rules.ts';
import { linesOf } from '../src/shapes.ts';

describe('a value written by hand', () => {
  it.each([
    ['a.dart', 'BorderRadius.circular(8)'],
    ['a.dart', 'BorderRadius.all(Radius.circular(8))'],
    ['a.dart', 'BorderRadiusDirectional.circular(8)'],
    ['a.dart', 'TextStyle(fontSize: big ? 20 : 16)'],
    ['a.tsx', 'style={{ fontSize: big ? 20 : 16 }}'],
    ['a.dart', 'const Color.fromARGB(255, 1, 2, 3)'],
    ['a.tsx', "<p style={{ font: '700 18px Arial' }}>"],
    ['a.tsx', "style={{ color: open ? 'red' : 'blue' }}"],
    ['a.tsx', '`<p style="font-size: 18px">`'],
    ['a.css', 'a { font-size: calc(var(--x) * 2) }'],
  ])('is found in %s: %s', (file, code) => {
    expect(writtenByHand(file, `\n${code}\n`)).toEqual([`${file}:2: ${code}`]);
  });

  it.each([
    ['a.dart', 'color: Color.lerp(one, other, 0.5), child: Radius.zero'],
    ['a.dart', 'BorderRadius.all(LookCorner.field)'],
    ['a.dart', 'x(fontSize: big ? one : other, count: 3)'],
    ['a.tsx', "const what = open ? 'order' : 'tan(1)'; // color: 'red'"],
    ['a.tsx', "style={{ font: 'var(--type-text)', color: 'var(--red)' }}"],
    ['a.css', 'a { font: var(--type-text); border-radius: 0 }'],
  ])('is not seen where there is none in %s: %s', (file, code) => {
    expect(writtenByHand(file, code)).toEqual([]);
  });
});

it('measures contrast as WCAG does', () => {
  expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrast('#767676', '#FFFFFF')).toBeCloseTo(4.54, 2);
});

describe('a drawing', () => {
  it('is understood in the short forms an icon may use', () => {
    expect(linesOf('m1 1h2v2l-1 0zM5 5a1 1 0 015 6')).toEqual([
      { to: 'M', at: [1, 1] },
      { to: 'L', at: [3, 1] },
      { to: 'L', at: [3, 3] },
      { to: 'L', at: [2, 3] },
      { to: 'Z', at: [] },
      { to: 'M', at: [5, 5] },
      { to: 'A', at: [1, 1, 0, 0, 1, 10, 11] },
    ]);
    // T and S mirror the point before them.
    expect(linesOf('M0 0q1-2 2 0t2 0').at(-1)).toEqual({ to: 'Q', at: [3, 2, 4, 0] });
    expect(linesOf('M0 0c0 1 1 2 2 2s2 1 2 2').at(-1)).toEqual({ to: 'C', at: [3, 2, 4, 3, 4, 4] });
  });

  it('that is not complete is refused', () => {
    expect(() => linesOf('M1 1L2')).toThrow('1 numbers');
  });
});
