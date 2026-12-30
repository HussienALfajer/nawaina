// S-007, finding and choosing: AC-1 to AC-10.
import { spawnSync } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { type Application, rgb, root, SPEC, STATES, serve, state, test } from './environment.ts';

const APPLICATIONS: Application[] = ['admin', 'agent', 'office', 'customer-web'];

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`on a device set to ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test('AC-1 the page shows every piece in every state of the spec', async ({ page, pieces }) => {
      await pieces();
      await expect(page.locator('body')).toHaveCSS('background-color', rgb(SPEC[scheme].ground));
      for (const [piece, names] of Object.entries(STATES))
        for (const name of names) await expect(state(page, piece, name), `${piece}: ${name}`).toBeVisible();
    });

    test('AC-4 of several choice cards one is chosen, by touch and by keyboard, with a frame and a tick', async ({
      page,
      pieces,
    }) => {
      await pieces();
      const cards = state(page, 'بطاقة الاختيار', 'عادي');
      const radios = cards.getByRole('radio');
      const chosen = () => cards.getByRole('radio', { checked: true });
      await expect(chosen()).toHaveCount(1);
      const [first, second] = [radios.nth(0), radios.nth(1)];
      await second.locator('xpath=ancestor-or-self::*[self::label or @role="radio"][1]').click();
      await expect(second).toBeChecked();
      await expect(chosen()).toHaveCount(1);

      // The frame around the chosen one, and the mark in it that the other does not show.
      const look = (radio: typeof first) =>
        radio.evaluate((element) => {
          const card = element.closest('label') ?? element;
          const lines = [...card.querySelectorAll('svg')].filter(
            (svg) => getComputedStyle(svg).visibility === 'visible' && getComputedStyle(svg).opacity !== '0',
          );
          const style = getComputedStyle(card);
          return { frame: style.borderTopColor, width: style.borderTopWidth, marks: lines.length };
        });
      const [other, mine] = [await look(first), await look(second)];
      expect(mine.frame).toBe(rgb(SPEC[scheme].ink));
      expect(Number.parseFloat(mine.width)).toBeGreaterThanOrEqual(2);
      expect(other.frame).not.toBe(mine.frame);
      expect(mine.marks).toBeGreaterThan(other.marks);

      await second.focus();
      await page.keyboard.press('ArrowUp');
      await expect(first).toBeChecked();
      await expect(chosen()).toHaveCount(1);

      const not = cards.getByRole('radio', { disabled: true });
      await expect(not).toHaveCount(1);
      await expect(not).toHaveAccessibleName(/لا توجد واحدة قريبة الآن/);
      await not.locator('xpath=ancestor-or-self::*[self::label or @role="radio"][1]').click({ force: true });
      await expect(not).not.toBeChecked();
      await expect(first).toBeChecked();
    });

    test('AC-10 the large noon has its outline, and on yellow a black one', async ({ page, pieces }) => {
      await pieces();
      const outline = (name: string) =>
        state(page, 'النون', name)
          .locator('svg')
          .first()
          .evaluate((svg) =>
            [...svg.querySelectorAll('path')]
              .map((path) => getComputedStyle(path))
              .filter(({ stroke, strokeWidth }) => stroke !== 'none' && Number.parseFloat(strokeWidth) > 1)
              .map(({ stroke }) => stroke),
          );
      expect(new Set(await outline('تحميل'))).toEqual(new Set([rgb(SPEC[scheme].ink)]));
      expect(new Set(await outline('على الأصفر'))).toEqual(new Set([rgb('#1A1920')]));
    });
  });
}

test('AC-1 no built application contains the page', async () => {
  test.setTimeout(180_000);
  const folder = mkdtempSync(join(tmpdir(), 'nawaina-pieces-'));
  try {
    for (const application of APPLICATIONS) {
      const out = join(folder, application);
      const built = spawnSync(
        process.execPath,
        ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir'],
        { cwd: resolve(root, 'apps', application), encoding: 'utf8', windowsHide: true },
      );
      expect(built.status, built.stderr).toBe(0);
      const files = globSync('**/*', { cwd: out }).map((file) => file.replaceAll('\\', '/'));
      expect(files).toContain('index.html');
      expect(files.filter((file) => /pieces/i.test(file))).toEqual([]);
      const texts = files.filter((file) => /\.(js|html|css)$/.test(file));
      const holding = texts.filter((file) =>
        /صفحة القطع|رُبى للنقل/.test(readFileSync(join(out, file), 'utf8')),
      );
      expect(holding).toEqual([]);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
});

test('AC-2 the choice of light, dark or the device stays after closing, in every web application', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  for (const application of APPLICATIONS) {
    const { url, stop } = await serve(application);
    const context = await browser.newContext({ colorScheme: 'light', locale: 'ar' });
    try {
      const ground = async (path: string) => {
        const page = await context.newPage();
        await page.goto(`${url}${path}`);
        // The page is drawn. One that only says «قريبًا» has no button.
        await expect(page.locator('#root > :not(.opening)').first()).toBeVisible();
        const colour = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        await page.close();
        return colour;
      };
      const choose = async (name: string) => {
        const page = await context.newPage();
        await page.goto(`${url}/pieces`);
        await page.getByRole('radio', { name, exact: true }).check({ force: true });
        await page.close();
        const again = await context.newPage();
        await again.goto(`${url}/pieces`);
        await expect(again.getByRole('radio', { name, exact: true })).toBeChecked();
        await again.close();
      };
      await choose('داكن');
      expect(await ground('/pieces'), application).toBe(rgb(SPEC.dark.ground));
      expect(await ground('/'), application).toBe(rgb(SPEC.dark.ground));
      await choose('كالجهاز');
      expect(await ground('/'), application).toBe(rgb(SPEC.light.ground));
      await choose('فاتح');
      const night = await context.newPage();
      await night.emulateMedia({ colorScheme: 'dark' });
      await night.goto(url);
      await expect(night.locator('body')).toHaveCSS('background-color', rgb(SPEC.light.ground));
    } finally {
      await context.close();
      stop();
    }
  }
});

test('AC-3 a field says its error together with how to repair it, keeps its label, and is cleared in place', async ({
  page,
  pieces,
}) => {
  await pieces();
  const wrong = state(page, 'حقل الكتابة', 'خطأ').getByRole('textbox');
  await expect(wrong).toHaveAccessibleName('رقم الهاتف');
  await expect(wrong).toHaveAttribute('aria-invalid', 'true');
  await expect(wrong).toHaveAccessibleDescription('الرقم ناقص. اكتب عشرة أرقام تبدأ بـ 09.');

  const written = state(page, 'حقل الكتابة', 'مكتوب');
  const field = written.getByRole('textbox');
  await field.fill('هبة');
  await expect(written.getByText('اسم الراكب', { exact: true })).toBeVisible();
  await written.getByRole('button', { name: 'امسح' }).click();
  await expect(field).toHaveValue('');
  await expect(field).toBeFocused();
});

for (const size of ['100%', '115%', '130%', '200%'])
  test(`AC-5 nothing below a list or a card moves when its content arrives, text at ${size}`, async ({
    page,
    pieces,
  }) => {
    await pieces();
    await page.addStyleTag({ content: `:root { font-size: ${size} }` });
    for (const piece of ['سطر القائمة', 'بطاقة الاختيار']) {
      const loading = state(page, piece, 'تحميل');
      const name = loading.locator('figcaption');
      await expect(loading.getByText('كراج البولمان').or(loading.getByText('تكسي أصفر'))).toHaveCount(0);
      /** On the page and not on the screen, because pressing the button can scroll. */
      const place = () =>
        name.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return { x, y: Math.round(y + scrollY), width, height };
        });
      const before = await place();
      await loading.getByRole('button', { name: 'أظهر المحتوى' }).click();
      await expect(loading.getByText('كراج البولمان').or(loading.getByText('تكسي أصفر'))).toBeVisible();
      expect(await place(), piece).toEqual(before);
    }
  });

/** The table of the spec. */
const PLACES: [string, string][] = [
  ['bus_station', '#1A63D8'],
  ['airport', '#1A63D8'],
  ['landmark', '#7A55C7'],
  ['public_office', '#7A55C7'],
  ['university', '#D4551F'],
  ['school', '#D4551F'],
  ['hospital', '#C8322B'],
  ['pharmacy', '#C8322B'],
  ['mosque', '#05856A'],
  ['church', '#05856A'],
  ['park', '#05856A'],
  ['market', '#A84A00'],
  ['restaurant', '#A84A00'],
  ['hotel', '#A84A00'],
  ['street', '#5E5E66'],
  ['unknown', '#5E5E66'],
];

test('AC-6 each of the 16 place types has its icon in its colour, and an unknown one the pin', async ({
  page,
  pieces,
}) => {
  await pieces();
  const tile = (type: string) =>
    // A place can be in a list of the page too.
    page
      .locator(`[data-place="${type}"]`)
      .first()
      .evaluate((element) => ({
        colour: getComputedStyle(element).backgroundColor,
        line: getComputedStyle(element.querySelector('path') as Element).stroke,
        drawing: [...element.querySelectorAll('path')].map((path) => path.getAttribute('d')).join(),
      }));
  const drawings = new Set<string>();
  for (const [type, colour] of PLACES) {
    const found = await tile(type);
    expect(found, type).toMatchObject({ colour: rgb(colour), line: rgb('#FFFFFF') });
    drawings.add(found.drawing);
  }
  expect(drawings.size).toBe(16);
  expect(await tile('from_the_future')).toEqual(await tile('unknown'));
});

/** What sticks out of the screen or is cut off. A frame that scrolls by itself may hold more, and so may
    the line that somebody writes in. */
const cutOff = (page: Page) =>
  page.evaluate(() => {
    const scrolls = (element: Element) => /auto|scroll/.test(getComputedStyle(element).overflowX);
    return [...document.querySelectorAll('main, main *, dialog[open] *')]
      .filter((element) => {
        const { left, right, width } = element.getBoundingClientRect();
        if (width === 0 || element.closest('svg')) return false;
        for (let at = element.parentElement; at; at = at.parentElement) if (scrolls(at)) return false;
        const style = getComputedStyle(element);
        if (style.clipPath !== 'none' || style.opacity === '0') return false;
        const text = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
        const hides = style.overflowX !== 'visible' || style.overflowY !== 'visible';
        // Nobody can scroll to the end of an example that the field cuts off, and the browser does not
        // count it as content.
        if (element instanceof HTMLInputElement && element.placeholder && !element.value) {
          const pen = document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D;
          pen.font = style.font;
          if (pen.measureText(element.placeholder).width > element.clientWidth) return true;
        }
        const cut =
          element.tagName !== 'INPUT' &&
          (text || hides) &&
          style.display !== 'inline' &&
          !scrolls(element) &&
          (element.scrollWidth > element.clientWidth + 1 ||
            (hides && element.scrollHeight > element.clientHeight + 1));
        return left < -0.5 || right > innerWidth + 0.5 || cut;
      })
      .map((element) => element.outerHTML.slice(0, 200));
  });

test('AC-8 with the largest text and a name of 40 letters nothing is cut off or wider than the screen', async ({
  page,
  pieces,
}) => {
  const name = 'عبدالرحمنمصطفىالحسينيالعبداللهالمحمدالعلي'.slice(0, 40);
  expect(name).toHaveLength(40);
  await pieces(`?name=${encodeURIComponent(name)}`);
  await page.addStyleTag({ content: ':root { font-size: 200% }' });
  expect(await page.getByText(name).count()).toBeGreaterThan(5);
  expect(await cutOff(page)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('AC-9 everything that can be pressed is at least 48 by 48, a seat 44', async ({ page, pieces }) => {
  await pieces();
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('main :is(button, a, input, [role=button], [role=radio])')]
      .map((element) => {
        // A radio is pressed through its label.
        const pressed = element instanceof HTMLInputElement ? (element.closest('label') ?? element) : element;
        const { width, height } = pressed.getBoundingClientRect();
        const least = /^المقعد \d/.test(element.getAttribute('aria-label') ?? '') ? 44 : 48;
        return { html: element.outerHTML.slice(0, 160), width, height, least };
      })
      .filter(({ width, height, least }) => width < least || height < least),
  );
  // A field is pressed anywhere in its frame.
  expect(small.filter(({ html }) => !/^<input/.test(html) || /radio/.test(html))).toEqual([]);
});

const moving = (page: Page) =>
  state(page, 'النون', 'تحميل').evaluate(
    (figure) =>
      figure.getAnimations({ subtree: true }).filter(({ playState }) => playState === 'running').length,
  );

test('AC-10 a noon that is scrolled off the screen draws no frames', async ({ page, pieces }) => {
  await pieces();
  await state(page, 'النون', 'تحميل').scrollIntoViewIfNeeded();
  await expect.poll(() => moving(page)).toBeGreaterThan(0);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => moving(page)).toBe(0);
  await state(page, 'النون', 'تحميل').scrollIntoViewIfNeeded();
  await expect.poll(() => moving(page)).toBeGreaterThan(0);
});

test.describe('with "reduce motion"', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('AC-10 AC-15 the noon stands half full and the road stands still', async ({ page, pieces }) => {
    await pieces();
    const noon = state(page, 'النون', 'تحميل').locator('svg').first();
    await noon.scrollIntoViewIfNeeded();
    expect(await moving(page)).toBe(0);
    const share = await noon.evaluate((svg) => {
      const level = svg.querySelector('g g') as SVGGElement;
      return new DOMMatrix(getComputedStyle(level).transform).f;
    });
    // `half` of packages/brand: at 215 half of the area is yellow.
    expect(share).toBe(215);
    for (const [piece, name] of [
      ['النون', 'انتظار كابتن'],
      ['زر السحب', 'انتظار كابتن'],
    ] as const) {
      const running = await state(page, piece, name).evaluate(
        (figure) =>
          figure.getAnimations({ subtree: true }).filter(({ playState }) => playState === 'running').length,
      );
      expect(running, piece).toBe(0);
    }
  });
});
