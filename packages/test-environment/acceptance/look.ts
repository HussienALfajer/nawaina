// S-006: how the connection check looks in a web application. The same for the two that still have it,
// so each of them calls `lookIn` from its own acceptance folder. Colours are those of the approved spec, by hand.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { WebApplication } from '../src/index.ts';
import { testOf } from './web-application.ts';

const ADDRESS = '**/v1/connection-checks';
const TRY = 'جرّب الاتصال';
const RETRY = 'أعد المحاولة';
const WAITING = 'جارٍ الاتصال…';
const SLOW = 'الاتصال بطيء، ما زلنا نحاول…';
const REQUEST_ID = '01981111-2222-7333-8444-555555555555';

const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;
const SPEC = {
  light: { ground: '#F2F4F5', ink: '#1A1920', soft: '#5E5E66', bone: '#E3E5E9', disc: '#1A1920' },
  dark: { ground: '#16151B', ink: '#F4F4F6', soft: '#B4B4BE', bone: '#373643', disc: '#0B0B0F' },
};
const NOTICES = {
  light: { information: '#E3ECFB', success: '#DDF3EC', error: '#FBE4E2' },
  dark: { information: '#1B2C4A', success: '#12352C', error: '#47201E' },
};
const [YELLOW, BLACK, WHITE] = ['#FFCF19', '#1A1920', '#FFFFFF'];
type Scheme = keyof typeof SPEC;
type Kind = keyof (typeof NOTICES)['light'];

const symbol = readFileSync(
  resolve(import.meta.dirname, '../../brand/logo/svg/nawaina-symbol-black.svg'),
  'utf8',
);
const BODY = / d="([^"]+)"/.exec(symbol)?.[1] ?? '';

const problem = (status: number, code: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({ type: 'about:blank', title: code, status, code, requestId: REQUEST_ID }),
});

/** Brings the screen into each of its seven states and lets `look` see it. */
async function everyState(page: Page, look: (state: string, kind: Kind, sentence: string) => Promise<void>) {
  const status = page.getByRole('status');
  const button = page.getByRole('button');
  const show = async (state: string, kind: Kind, sentence: string) => {
    await expect(status).toHaveText(sentence);
    await look(state, kind, sentence);
  };
  await show('new', 'information', 'لم تجرّب الاتصال بعد.');

  let answer = () => {};
  const answered = new Promise<void>((done) => {
    answer = done;
  });
  await page.route(ADDRESS, async (route) => {
    await answered;
    const body = { id: REQUEST_ID, number: 12, app: 'office', receivedAt: '2026-12-24T22:05:00.000Z' };
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await button.click();
  await show('waiting', 'information', WAITING);
  await show('slow', 'information', SLOW);
  answer();
  await show('saved', 'success', 'وصل طلبك وحُفظ برقم 12 عند الساعة 01:05 بتوقيت سوريا.');
  await page.unroute(ADDRESS);

  await page.route(ADDRESS, (route) => route.abort());
  await button.click();
  await show('not-reachable', 'error', 'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.');
  await page.route(ADDRESS, (route) => route.fulfill(problem(503, 'database_unavailable')));
  await button.click();
  await show('database-down', 'error', 'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.');
  await page.route(ADDRESS, (route) => route.fulfill(problem(500, 'internal_error')));
  await button.click();
  await show(
    'unexpected',
    'error',
    `حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز: ${REQUEST_ID}`,
  );
}

/** The area with a colour of its own that an element stands on, and the drawing in it. */
const noticeOf = (page: Page) =>
  page.getByRole('status').evaluate((element) => {
    let box: Element | null = element;
    while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement;
    const drawing = [...(box?.querySelectorAll('svg path, svg circle') ?? [])];
    return {
      colour: box ? getComputedStyle(box).backgroundColor : '',
      drawing: drawing.map((part) => part.getAttribute('d') ?? part.outerHTML).join(' '),
    };
  });

/** The circle at the end of the button: its colour, and whether the noon or something else is in it. */
const circleOf = (page: Page) =>
  page.getByRole('button').evaluate((button, body) => {
    const svg = button.querySelector('svg');
    let circle = svg?.parentElement ?? null;
    while (circle && getComputedStyle(circle).backgroundColor === 'rgba(0, 0, 0, 0)')
      circle = circle.parentElement;
    const place = circle?.getBoundingClientRect();
    const around = button.getBoundingClientRect();
    const line = svg?.querySelector('path');
    return {
      colour: circle ? getComputedStyle(circle).backgroundColor : '',
      round: place ? Math.abs(place.width - place.height) < 0.5 : false,
      atTheEnd: place ? place.left - around.left < around.right - place.right : false,
      line: line ? getComputedStyle(line).stroke : '',
      noon: [...(svg?.querySelectorAll('path') ?? [])].some((path) => path.getAttribute('d')?.includes(body)),
      moving: button.getAnimations({ subtree: true }).filter(({ playState }) => playState === 'running')
        .length,
    };
  }, BODY);

/** How much of the noon in the button is yellow, from 0 to 1, as the eye sees it. */
async function filled(page: Page): Promise<number> {
  const picture = await page.locator('button svg').screenshot({ animations: 'allow' });
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.drawImage(image, 0, 0);
    const { data: points } = context.getImageData(0, 0, image.width, image.height);
    let [yellow, rest] = [0, 0];
    for (let at = 0; at < points.length; at += 4) {
      const near = (r: number, g: number, b: number) =>
        Math.abs((points[at] ?? 0) - r) +
          Math.abs((points[at + 1] ?? 0) - g) +
          Math.abs((points[at + 2] ?? 0) - b) <
        24;
      if (near(0xff, 0xcf, 0x19)) yellow += 1;
      else if (near(0x8e, 0x8d, 0x99)) rest += 1;
    }
    return yellow / Math.max(1, yellow + rest);
  }, picture.toString('base64'));
}

type Drawn = { what: string; colour: string; on: string; text: boolean };
/** Every text and every icon on the screen with the colour behind it. */
const everythingDrawn = (page: Page): Promise<Drawn[]> =>
  page.evaluate(() => {
    const clear = (colour: string) => colour === 'none' || /^rgba\(.*, 0\)$/.test(colour);
    const behind = (element: Element | null): string => {
      for (let at = element; at; at = at.parentElement) {
        const { backgroundColor } = getComputedStyle(at);
        if (!clear(backgroundColor)) return backgroundColor;
      }
      return 'nothing';
    };
    const drawn: { what: string; colour: string; on: string; text: boolean }[] = [];
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { parentElement, textContent } = texts.currentNode;
      if (!parentElement || !textContent?.trim() || parentElement.closest('script, style')) continue;
      const { color } = getComputedStyle(parentElement);
      drawn.push({ what: textContent, colour: color, on: behind(parentElement), text: true });
    }
    for (const path of document.querySelectorAll('svg path, svg circle, svg rect')) {
      if (path.closest('clipPath, defs, mask')) continue;
      const { fill, stroke } = getComputedStyle(path);
      for (const colour of [fill, stroke])
        if (!clear(colour)) drawn.push({ what: 'a drawing', colour, on: behind(path), text: false });
    }
    return drawn;
  });

export function lookIn(web: WebApplication, arabicName: string): void {
  const test = testOf(web);

  for (const scheme of ['light', 'dark'] as const satisfies Scheme[]) {
    test.describe(`on a device set to ${scheme}`, () => {
      test.use({ colorScheme: scheme });
      const colours = SPEC[scheme];

      test('AC-1 colours, typeface and the main button are those of the spec, texts and order unchanged', async ({
        page,
        nawaina,
      }) => {
        await page.goto(nawaina.webUrl);
        await expect(page.locator('body')).toHaveCSS('background-color', rgb(colours.ground));
        await expect(page.getByRole('heading')).toHaveCSS('color', rgb(colours.ink));
        await expect(page.getByText(arabicName, { exact: true })).toHaveCSS('color', rgb(colours.soft));

        const button = page.getByRole('button');
        await expect(button).toHaveCSS('background-color', rgb(YELLOW));
        await expect(button).toHaveCSS('color', rgb(BLACK));
        expect(await circleOf(page)).toEqual({
          colour: rgb(BLACK),
          round: true,
          atTheEnd: true,
          line: rgb(WHITE),
          noon: false,
          moving: 0,
        });

        const typeface = await page.evaluate(async () => {
          await document.fonts.ready;
          const loaded = [...document.fonts].filter(({ status }) => status === 'loaded');
          const used = ['h1', 'button', '[role=status]'].map(
            (selector) =>
              getComputedStyle(document.querySelector(selector) as Element).fontFamily.split(',')[0],
          );
          return [...loaded.map(({ family }) => family), ...used].map((name) => name?.replaceAll('"', ''));
        });
        expect(new Set(typeface)).toEqual(new Set(['Alexandria']));

        const texts = (await page.locator('main').innerText()).split('\n').filter((line) => line.trim());
        expect(texts).toEqual([arabicName, 'فحص الاتصال', 'لم تجرّب الاتصال بعد.', TRY]);
      });

      test('AC-4 AC-7 AC-8 the seven states: the right notice, told apart without colour, only pairs of the source, nothing cut off', async ({
        page,
        nawaina,
      }) => {
        const { colours: names, pairs } = await import('../../brand/src/look.ts');
        const time = scheme === 'light' ? 'day' : 'night';
        const allowed = (part: 'text' | 'marks') =>
          new Set(
            Object.entries(pairs as Record<string, Partial<Record<'text' | 'marks', string[]>>>).flatMap(
              ([ground, on]) =>
                (on[part] ?? []).map((name) => {
                  const value = (id: string) =>
                    rgb((names as Record<string, Record<string, string>>)[id]?.[time] ?? '');
                  return `${value(name)} on ${value(ground)}`;
                }),
            ),
          );
        const [text, marks] = [allowed('text'), allowed('marks')];

        await page.goto(nawaina.webUrl);
        await page.addStyleTag({ content: ':root { font-size: 200% }' });
        const drawings: Record<Kind, Set<string>> = {
          information: new Set(),
          success: new Set(),
          error: new Set(),
        };
        await everyState(page, async (state, kind) => {
          const { colour, drawing } = await noticeOf(page);
          expect(colour, state).toBe(rgb(NOTICES[scheme][kind]));
          expect(drawing, `${state} has no icon`).not.toBe('');
          drawings[kind].add(drawing);

          for (const { what, colour, on, text: isText } of await everythingDrawn(page)) {
            const pair = `${colour} on ${on}`;
            expect(isText ? text : marks, `${state}: ${what} is ${pair}`).toContain(pair);
          }

          const outside = await page.evaluate(() => {
            const all = [...document.querySelectorAll('main, main *')];
            return all
              .filter((element) => {
                const { left, right } = element.getBoundingClientRect();
                const cut = element instanceof HTMLElement && element.scrollWidth > element.clientWidth + 1;
                const inline = getComputedStyle(element).display === 'inline';
                return !element.closest('svg') && (left < 0 || right > innerWidth || (cut && !inline));
              })
              .map((element) => element.outerHTML);
          });
          expect(outside, state).toEqual([]);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
          await expect(page.getByRole('status')).toHaveCSS('direction', 'rtl');
        });
        // One drawing for each kind, and never the same for two of them.
        const seen = Object.values(drawings).map((set) => [...set]);
        expect(seen.map((set) => set.length)).toEqual([1, 1, 1]);
        expect(new Set(seen.flat()).size).toBe(3);
      });

      test('AC-2 while an answer takes 5 seconds the button is grey, its noon fills and empties, and nothing is sent twice', async ({
        page,
        nawaina,
      }) => {
        await page.goto(nawaina.webUrl);
        let requests = 0;
        // Not before the second press, however long the pictures take on a slow computer.
        let pressedAgain = () => {};
        const secondPress = new Promise<void>((done) => {
          pressedAgain = done;
        });
        await page.route(ADDRESS, async (route) => {
          requests += 1;
          await Promise.all([secondPress, new Promise((done) => setTimeout(done, 5_000))]);
          await route.continue();
        });
        const button = page.getByRole('button');
        await button.click();
        await expect(button).toHaveCSS('background-color', rgb(colours.bone));
        const circle = await circleOf(page);
        expect(circle).toMatchObject({ colour: rgb(colours.disc), noon: true, atTheEnd: true });
        expect(circle.moving).toBeGreaterThan(0);

        const levels: number[] = [];
        for (let look = 0; look < 14; look += 1) {
          levels.push(await filled(page));
          await page.waitForTimeout(190);
        }
        expect(Math.max(...levels), levels.join()).toBeGreaterThan(0.95);
        expect(Math.min(...levels), levels.join()).toBeLessThan(0.05);

        await button.click({ force: true });
        await expect(page.getByRole('status')).toHaveText(SLOW);
        pressedAgain();
        await expect(page.getByRole('status')).toContainText('وصل طلبك', { timeout: 6_000 });
        expect(requests).toBe(1);
        await expect(button).toHaveCSS('background-color', rgb(YELLOW));
        expect(await circleOf(page)).toMatchObject({ colour: rgb(BLACK), noon: false, moving: 0 });
      });
    });
  }

  test.describe('with "reduce motion"', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('AC-3 the noon stands half full, and the sentences are the same', async ({ page, nawaina }) => {
      await page.goto(nawaina.webUrl);
      await page.route(ADDRESS, () => {});
      await page.getByRole('button').click();
      await expect(page.getByRole('status')).toHaveText(WAITING);
      expect(await circleOf(page)).toMatchObject({ noon: true, moving: 0 });
      const first = await filled(page);
      expect(first).toBeGreaterThan(0.3);
      expect(first).toBeLessThan(0.7);
      await expect(page.getByRole('status')).toHaveText(SLOW, { timeout: 5_000 });
      expect(await filled(page)).toBeCloseTo(first, 2);
      await expect(page.getByRole('button')).toHaveText(TRY);
    });
  });

  test('AC-9 nothing comes from another address, and the text can be read before the font arrives', async ({
    page,
    nawaina,
  }) => {
    const elsewhere: string[] = [];
    const fonts: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'font') fonts.push(request.url());
      if (!request.url().startsWith(nawaina.webUrl) && !request.url().startsWith('data:'))
        elsewhere.push(request.url());
    });
    await page.route('**/*.woff2', () => {});
    await page.goto(nawaina.webUrl, { waitUntil: 'commit' });
    await expect(page.getByRole('button', { name: TRY })).toBeVisible();
    await expect.poll(() => fonts.length).toBeGreaterThan(0);
    // Past the moment in which a browser hides text that waits for its font.
    const drawn = await page.evaluate(() =>
      [...document.fonts].map(({ display, status }) => ({ display, status })),
    );
    expect(drawn).toEqual([{ display: 'swap', status: 'loading' }]);
    expect(elsewhere).toEqual([]);
  });

  test('AC-11 the licence of the font and the credit of the icons have an address', async ({
    page,
    nawaina,
  }) => {
    const response = await page.goto(`${nawaina.webUrl}/licences.html`);
    expect(response?.status()).toBe(200);
    const text = page.locator('body');
    await expect(text).toContainText('SIL OPEN FONT LICENSE Version 1.1');
    await expect(text).toContainText('Copyright 2022 The Alexandria Project Authors');
    await expect(text).toContainText('أيقونات Solar من تصميم 480 Design، برخصة CC BY 4.0');
    await expect(text).toContainText('creativecommons.org/licenses/by/4.0');
    await expect(text).toContainText('غيّرنا ألوانها');
  });

  test(`the button keeps the name «${RETRY}» after a failure`, async ({ page, nawaina }) => {
    await page.goto(nawaina.webUrl);
    await page.route(ADDRESS, (route) => route.abort());
    await page.getByRole('button').click();
    await expect(page.getByRole('button')).toHaveText(RETRY);
    expect(await circleOf(page)).toMatchObject({ colour: rgb(BLACK), noon: false });
  });
}
