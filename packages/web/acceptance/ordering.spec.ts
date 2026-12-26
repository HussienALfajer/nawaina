// S-007, ordering and waiting: AC-12 to AC-19.
import { expect, type Locator, type Page } from '@playwright/test';
import { rgb, SPEC, state, test } from './environment.ts';

const pullOf = (page: Page) => state(page, 'زر السحب', 'عادي');
/** The page answers an order only when «أجب» is pressed, so no test depends on a clock. */
const orders = (page: Page) => pullOf(page).getByRole('status');

/** Where the piece is, without its name below it. */
async function track(figure: Locator) {
  const button = figure.getByRole('button').first();
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  if (!box) throw new Error('the pull is not on the screen');
  return box;
}

/** Pulls from the right end over a share of the way, which is the width without the circle's place (68). */
async function pull(page: Page, share: number) {
  const { x, y, width, height } = await track(pullOf(page));
  const [startX, middle, way] = [x + width - 34, y + height / 2, width - 68];
  await page.mouse.move(startX, middle);
  await page.mouse.down();
  await page.mouse.move(startX - (way * share) / 2, middle, { steps: 4 });
  await page.mouse.move(startX - way * share, middle, { steps: 4 });
  await page.mouse.up();
}

/** How far the black circle is from the right end. */
const travelled = (page: Page) =>
  pullOf(page).evaluate((figure, black) => {
    const circle = [...figure.querySelectorAll('*')].find((element) => {
      const { width, height } = element.getBoundingClientRect();
      return getComputedStyle(element).backgroundColor === black && width === height && width > 40;
    });
    const around = circle?.parentElement?.getBoundingClientRect();
    return circle && around ? Math.round(around.right - circle.getBoundingClientRect().right) : Number.NaN;
  }, rgb('#1A1920'));

test('AC-12 let go before 72% it returns and orders nothing, at 72% it orders once however often it is pulled', async ({
  page,
  pieces,
}) => {
  await pieces();
  const rest = await travelled(page);
  await pull(page, 0.68);
  await expect.poll(() => travelled(page)).toBe(rest);
  await expect(orders(page)).toHaveText('الطلبات: 0');

  await pull(page, 0.75);
  await expect(orders(page)).toHaveText('الطلبات: 1');
  await pull(page, 1);
  await pull(page, 1);
  await expect(orders(page)).toHaveText('الطلبات: 1');
  await pullOf(page).getByRole('button', { name: 'أجب', exact: true }).click();
  await expect.poll(() => travelled(page)).toBe(rest);
  await pull(page, 1);
  await expect(orders(page)).toHaveText('الطلبات: 2');
});

test('AC-13 a press orders nothing and shows the movement; Enter, Space and a screen reader order', async ({
  page,
  pieces,
}) => {
  await pieces();
  const rest = await travelled(page);
  const box = await track(pullOf(page));
  await pullOf(page).evaluate((figure, black) => {
    // The furthest place of the circle, however short the movement is.
    const circle = [...figure.querySelectorAll('*')].find((element) => {
      const { width, height } = element.getBoundingClientRect();
      return getComputedStyle(element).backgroundColor === black && width === height && width > 40;
    }) as Element;
    const start = circle.getBoundingClientRect().right;
    const seen = figure as HTMLElement & { furthest?: number };
    seen.furthest = 0;
    const look = () => {
      seen.furthest = Math.max(seen.furthest ?? 0, start - circle.getBoundingClientRect().right);
      requestAnimationFrame(look);
    };
    look();
  }, rgb('#1A1920'));
  await page.mouse.click(box.x + box.width - 34, box.y + box.height / 2);
  await expect
    .poll(() => pullOf(page).evaluate((figure) => (figure as HTMLElement & { furthest?: number }).furthest))
    .toBeGreaterThan(10);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => travelled(page)).toBe(rest);
  await expect(orders(page)).toHaveText('الطلبات: 0');

  const button = pullOf(page).getByRole('button', { name: 'اسحب لتطلب الآن' });
  const answer = () => pullOf(page).getByRole('button', { name: 'أجب', exact: true }).click();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveText('الطلبات: 1');
  await answer();
  await button.focus();
  await page.keyboard.press('Space');
  await expect(orders(page)).toHaveText('الطلبات: 2');
  await answer();
  // What TalkBack and VoiceOver do: they press the button they found, without a finger on it.
  await button.evaluate((element: HTMLElement) => {
    for (const type of ['mousedown', 'mouseup', 'click'])
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1 }));
  });
  await expect(orders(page)).toHaveText('الطلبات: 3');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, isMobile: true });

  test('AC-14 a finger that starts on the pull and moves up scrolls the page and orders nothing', async ({
    page,
    pieces,
  }) => {
    await pieces();
    const { x, y, width, height } = await track(pullOf(page));
    const before = await page.evaluate(() => scrollY);
    const client = await page.context().newCDPSession(page);
    const [startX, startY] = [x + width - 34, y + height / 2];
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', step: number) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: startX - 2 * step, y: startY - 22 * step }],
      });
    await touch('touchStart', 0);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', step);
    await touch('touchEnd', 0);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100);
    await expect(orders(page)).toHaveText('الطلبات: 0');
  });

  test('AC-12 a finger that pulls to the end orders once', async ({ page, pieces }) => {
    await pieces();
    const { x, y, width, height } = await track(pullOf(page));
    const client = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', share: number) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd' ? [] : [{ x: x + width - 34 - (width - 68) * share, y: y + height / 2 }],
      });
    await touch('touchStart', 0);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', step / 10);
    await touch('touchEnd', 1);
    await expect(orders(page)).toHaveText('الطلبات: 1');
  });
});

for (const size of ['130%', '200%'])
  test(`AC-15 with text at ${size} waiting is still as high as the pull`, async ({ page, pieces }) => {
    await pieces();
    await page.addStyleTag({ content: `:root { font-size: ${size} }` });
    const waiting = state(page, 'زر السحب', 'انتظار كابتن').getByRole('button');
    expect((await waiting.boundingBox())?.height).toBe((await track(pullOf(page))).height);
  });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`on a device set to ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test('AC-15 while waiting the noon stands still and the road passes to the right, as high as the pull', async ({
      page,
      pieces,
    }) => {
      await pieces();
      const waiting = state(page, 'زر السحب', 'انتظار كابتن');
      await waiting.scrollIntoViewIfNeeded();
      const button = waiting.getByRole('button');
      await expect(button).toHaveCSS('background-color', rgb(SPEC[scheme].bone));
      await expect(button).toHaveCSS('color', rgb(SPEC[scheme].ink));
      expect((await button.boundingBox())?.height).toBe((await track(pullOf(page))).height);
      await button.scrollIntoViewIfNeeded();
      const moves = () =>
        waiting.evaluate((figure) =>
          figure.getAnimations({ subtree: true }).map((animation) => {
            const { target } = animation.effect as KeyframeEffect;
            const frames = (animation.effect as KeyframeEffect).getKeyframes();
            const shift = (frame?: ComputedKeyframe) =>
              Number.parseFloat(
                /-?\d+(\.\d+)?/.exec(String(frame?.transform ?? '').replace('X', ''))?.[0] ?? '0',
              );
            return {
              inNoon: Boolean(target?.querySelector('path')) || target?.tagName === 'path',
              running: animation.playState === 'running',
              right: shift(frames.at(-1)) > shift(frames[0]),
            };
          }),
        );
      await expect.poll(moves).toEqual([{ inNoon: false, running: true, right: true }]);
    });
  });
}

test('AC-16 without a destination or without internet the pull says why and does not move, and comes back by itself', async ({
  page,
  pieces,
  context,
}) => {
  await pieces();
  const first = state(page, 'زر السحب', 'قبل الاختيار').getByRole('button').first();
  await expect(first).toHaveAccessibleName('اختر وجهتك أولًا');
  await expect(first).toBeDisabled();

  await context.setOffline(true);
  const button = pullOf(page).getByRole('button').first();
  await expect(button).toHaveAccessibleName('ينتظر الإنترنت');
  await expect(button).toBeDisabled();
  await pull(page, 1);
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(orders(page)).toHaveText('الطلبات: 0');

  await context.setOffline(false);
  await expect(button).toHaveAccessibleName('اسحب لتطلب الآن');
  await pull(page, 1);
  await expect(orders(page)).toHaveText('الطلبات: 1');
});

/** What the browser itself hands to a screen reader. Playwright's own roles know nothing of a dialog. */
async function headings(page: Page): Promise<string[]> {
  const client = await page.context().newCDPSession(page);
  const { nodes } = await client.send('Accessibility.getFullAXTree');
  await client.detach();
  return nodes
    .filter(({ role, ignored }) => role?.value === 'heading' && !ignored)
    .map(({ name }) => name?.value);
}

test('AC-17 the sheet closes four ways and gives the focus back; while open the Tab key stays inside', async ({
  page,
  pieces,
}) => {
  await pieces();
  const opener = state(page, 'الورقة', 'عادي').getByRole('button', { name: 'افتح الورقة' });
  const sheet = page.getByRole('dialog', { name: 'هل تلغي الرحلة؟' });
  const closings: [string, () => Promise<unknown>][] = [
    ['its button', () => sheet.getByRole('button', { name: 'أغلق' }).click()],
    ['the backdrop', () => page.mouse.click(180, 20)],
    ['Escape', () => page.keyboard.press('Escape')],
    ['the choice in it', () => sheet.getByRole('button', { name: 'أبقِ الرحلة' }).click()],
  ];
  for (const [how, close] of closings) {
    await opener.click();
    await expect(sheet, how).toBeVisible();
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(
        await sheet.evaluate((element) => element.contains(document.activeElement)),
        `${how}: ${key}`,
      ).toBe(true);
    }
    // A screen reader gets nothing behind it.
    const read = await headings(page);
    expect(read, how).toContain('هل تلغي الرحلة؟');
    expect(read, how).not.toContain('صفحة القطع');
    // Until it has risen, so that the backdrop is where it is pressed.
    await sheet.evaluate((element) =>
      Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished)),
    );
    await close();
    await expect(sheet, how).toBeHidden();
    await expect(opener, how).toBeFocused();
  }
});

test('AC-18 a sheet higher than a small phone with the largest text scrolls to its buttons', async ({
  page,
  pieces,
}) => {
  await pieces();
  await page.addStyleTag({ content: ':root { font-size: 200% }' });
  await state(page, 'الورقة', 'عادي').getByRole('button', { name: 'افتح الورقة' }).click();
  const last = page.getByRole('dialog').getByRole('button', { name: 'ألغِ الرحلة' });
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  const top = page.getByRole('dialog').getByRole('heading');
  await top.scrollIntoViewIfNeeded();
  await expect(top).toBeInViewport({ ratio: 1 });
});

test('AC-19 the chosen tab is filled with yellow, bold, and named as chosen', async ({ page, pieces }) => {
  await pieces();
  const bar = state(page, 'شريط التبويب', 'عادي');
  const tabs = bar.getByRole('button');
  const look = (tab: Locator) =>
    tab.evaluate((element, yellow) => {
      const word = [...element.querySelectorAll('*')]
        .filter((child) => child.children.length === 0 && child.textContent?.trim())
        .at(-1);
      const filled = [...element.querySelectorAll('svg path')].filter(
        (path) => getComputedStyle(path).fill === yellow && path.getBoundingClientRect().height > 0,
      );
      const layer = filled[0]?.closest('g') ?? filled[0];
      return {
        weight: word ? getComputedStyle(word).fontWeight : '',
        yellow: filled.length > 0 && !/inset\(100%/.test(layer ? getComputedStyle(layer).clipPath : ''),
      };
    }, rgb('#FFCF19'));
  await expect(tabs).toHaveCount(4);
  await tabs.nth(1).click();
  await expect(bar.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => look(tabs.nth(1))).toEqual({ weight: '700', yellow: true });
  await expect.poll(() => look(tabs.nth(0))).toEqual({ weight: '400', yellow: false });
});
