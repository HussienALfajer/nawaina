// S-007, coach and counter: AC-20 to AC-26.
import { expect, type Page } from '@playwright/test';
import { readShared, rgb, SPEC, state, test } from './environment.ts';

type Plan = { seats: number; rows: (number | 'aisle' | 'door' | null)[][] };
const COACHES: Plan[] = readShared('coaches.json');

const seat = (page: Page, plan: string, number: number) =>
  state(page, 'البولمان', plan).getByRole('button', { name: new RegExp(`^المقعد ${number}،`) });

for (const { seats, rows } of COACHES) {
  test(`AC-20 AC-24 of ${seats} seats each stands in its place, and none is under 44`, async ({
    page,
    pieces,
  }) => {
    await pieces();
    const plan = state(page, 'البولمان', `${seats} مقعدًا`);
    await expect(plan.getByRole('button', { name: /^المقعد \d+،/ })).toHaveCount(seats);
    const [columns, lines] = [new Map<number, number>(), new Map<number, number>()];
    for (const [row, cells] of rows.entries()) {
      for (const [column, number] of cells.entries()) {
        if (typeof number !== 'number') continue;
        const box = await seat(page, `${seats} مقعدًا`, number).boundingBox();
        if (!box) throw new Error(`seat ${number} is not on the screen`);
        expect(box.width, `seat ${number}`).toBeGreaterThanOrEqual(44);
        expect(box.height, `seat ${number}`).toBeGreaterThanOrEqual(44);
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        // The same column is above the same column, the same row beside the same row.
        expect(x, `seat ${number}`).toBeCloseTo(columns.get(column) ?? x, 0);
        expect(y, `seat ${number}`).toBeCloseTo(lines.get(row) ?? y, 0);
        columns.set(column, x);
        lines.set(row, y);
      }
    }
    const rising = (places: Map<number, number>) => [...places].sort(([a], [b]) => a - b).map(([, at]) => at);
    for (const places of [rising(columns), rising(lines)])
      expect(places).toEqual([...places].sort((a, b) => a - b));
    // Five beside each other in the last row, inside the screen.
    expect(rows.at(-1)).toHaveLength(5);
    expect(columns.size).toBe(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}

test('AC-21 every look has its name for a screen reader, differs without colour, and is explained in words', async ({
  page,
  pieces,
}) => {
  await pieces();
  const names: Record<string, RegExp> = {
    فارغ: /^المقعد \d+، فارغ$/,
    اخترته: /^المقعد \d+، اخترته$/,
    'محجوز لرجل': /^المقعد \d+، محجوز لرجل$/,
    'محجوز لامرأة': /^المقعد \d+، محجوز لامرأة$/,
    'محجوز مؤقتًا': /^المقعد \d+، محجوز مؤقتًا$/,
    'لا يُباع هنا': /^المقعد \d+، لا يُباع هنا$/,
  };
  const drawings = new Set<string>();
  for (const [name, spoken] of Object.entries(names)) {
    const one = state(page, 'المقعد', name).getByRole('button');
    await expect(one).toHaveAccessibleName(spoken);
    drawings.add(
      await one.evaluate(
        (element) =>
          `${/\d/.test(element.textContent ?? '')} ${[...element.querySelectorAll('path')].map((path) => path.getAttribute('d')).join()}`,
      ),
    );
  }
  expect(drawings.size).toBe(6);

  // Beside the plan, in words.
  const plan = state(page, 'البولمان', '45 مقعدًا');
  for (const name of Object.keys(names)) await expect(plan.getByText(name, { exact: true })).toBeVisible();
});

test('AC-21 each of the seven domain states gets the look of the table', async () => {
  const { seatLook } = await import('../src/seat-look.ts');
  const other = { mine: false, passenger: 'woman' } as const;
  expect(seatLook('available', other)).toBe('free');
  expect(seatLook('held', other)).toBe('held');
  expect(seatLook('held', { mine: true, passenger: 'woman' })).toBe('chosen');
  for (const state of ['awaiting_payment', 'payment_submitted', 'sold'] as const) {
    expect(seatLook(state, other)).toBe('woman');
    expect(seatLook(state, { mine: false, passenger: 'man' })).toBe('man');
  }
  for (const state of ['blocked', 'allotted'] as const) expect(seatLook(state, other)).toBe('unsold');
});

test('AC-22 only a free or the chosen seat can be pressed', async ({ page, pieces }) => {
  await pieces();
  const plan = state(page, 'البولمان', '45 مقعدًا');
  const named = (what: string) => plan.getByRole('button', { name: new RegExp(`، ${what}$`) });
  await expect(named('اخترته')).toHaveCount(1);
  const free = named('فارغ').first();
  const number = /\d+/.exec((await free.getAttribute('aria-label')) ?? '')?.[0];
  await free.click();
  await expect(named('اخترته')).toHaveCount(1);
  await expect(named('اخترته')).toHaveAccessibleName(`المقعد ${number}، اخترته`);
  await named('اخترته').click();
  await expect(named('اخترته')).toHaveCount(0);
  for (const what of ['محجوز لرجل', 'محجوز لامرأة', 'محجوز مؤقتًا', 'لا يُباع هنا']) {
    await expect(named(what).first()).toBeDisabled();
    await named(what).first().click({ force: true });
    await expect(named('اخترته')).toHaveCount(0);
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`on a device set to ${scheme}`, () => {
    test.use({ colorScheme: scheme });

    test('AC-22 a chosen seat that somebody else takes has the red frame, and the notice names it', async ({
      page,
      pieces,
    }) => {
      await pieces();
      const plan = state(page, 'البولمان', 'سبقك أحد');
      await expect(plan.getByText('سبقك أحد إلى المقعد 8.')).toBeVisible();
      await expect(plan.getByText('لم يُحجز لك شيء. اختر غيره.')).toBeVisible();
      const lost = seat(page, 'سبقك أحد', 8);
      await expect(lost).toBeDisabled();
      const frame = await lost.evaluate((element) => {
        const style = getComputedStyle(element);
        return `${style.outlineColor} ${style.outlineWidth} ${style.outlineStyle}`;
      });
      expect(frame).toBe(`${rgb(SPEC[scheme].bad)} 3px solid`);
    });

    test('AC-25 the ticket stays white, and a booking that is not paid is not a ticket', async ({
      page,
      pieces,
    }) => {
      await pieces();
      const paper = (name: string) =>
        state(page, 'التذكرة', name)
          .getByText('رُبى للنقل')
          .evaluate((element) => {
            for (let at: Element | null = element; at; at = at.parentElement) {
              const { backgroundColor } = getComputedStyle(at);
              if (backgroundColor !== 'rgba(0, 0, 0, 0)') return backgroundColor;
            }
            return '';
          });
      for (const name of ['جاهزة', 'بلا إنترنت', 'ملغاة', 'حجز غير مدفوع'])
        expect(await paper(name), name).toBe(rgb('#FFFFFF'));

      const ready = state(page, 'التذكرة', 'جاهزة');
      await expect(ready.getByRole('img', { name: 'رمز التذكرة' })).toBeVisible();
      await expect(ready.getByText('14', { exact: true })).toBeVisible();
      await expect(state(page, 'التذكرة', 'بلا إنترنت').getByText('محفوظة على هاتفك')).toBeVisible();
      const time = state(page, 'التذكرة', 'ملغاة').getByText('07:30');
      await expect(time).toHaveCSS('text-decoration-line', 'line-through');

      const booking = state(page, 'التذكرة', 'حجز غير مدفوع');
      await expect(booking.getByText('حجز غير مدفوع', { exact: true }).first()).toBeVisible();
      await expect(booking.getByRole('img')).toHaveCount(0);
      await expect(booking.getByText('تذكرة')).toHaveCount(0);
      await expect(booking.getByText(/900\sل\.س/)).toBeVisible();
    });
  });
}

test('AC-23 without internet the plan is faded, says from when it is, and no seat can be pressed', async ({
  page,
  pieces,
}) => {
  await pieces();
  const plan = state(page, 'البولمان', 'بلا إنترنت');
  await expect(plan.getByText(/10:42/)).toBeVisible();
  const seats = plan.getByRole('button', { name: /^المقعد/ });
  expect(await seats.count()).toBeGreaterThan(9);
  for (const one of await seats.all()) await expect(one).toBeDisabled();
  const faded = await seats.first().evaluate((element) => {
    let opacity = 1;
    for (let at: Element | null = element; at; at = at.parentElement)
      opacity *= Number(getComputedStyle(at).opacity);
    return opacity;
  });
  expect(faded).toBeLessThan(0.8);
});

type Amount = { minor: number; digits: string; text: string };
test('AC-26 every amount is written as the shared cases say', async () => {
  const { amount } = await import('../src/amount.ts');
  for (const { minor, text } of readShared('amounts.json') as Amount[])
    expect(amount(minor).replaceAll('\u00a0', ' ')).toBe(text);
});

test('AC-26 amounts stand under each other by their digits', async ({ page, pieces }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await pieces();
  const table = state(page, 'الجدول', 'عادي').getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveCount(7);
  /** Where the last digit of the whole pounds ends. */
  const ends = await table.evaluate((element) => {
    const found: Record<string, number> = {};
    for (const wanted of ['44.50', '900', '1,850', '12,400']) {
      const cell = [...element.querySelectorAll('td')].find((td) => {
        const shown = td.cloneNode(true) as HTMLElement;
        for (const hidden of shown.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
        return shown.textContent?.trim() === wanted;
      });
      const texts = document.createTreeWalker(cell as Node, NodeFilter.SHOW_TEXT);
      const last = (wanted.split('.')[0] as string).length;
      const node = texts.nextNode() as Text;
      const range = document.createRange();
      range.setStart(node, last - 1);
      range.setEnd(node, last);
      found[wanted] = range.getBoundingClientRect().right;
    }
    return found;
  });
  const places = Object.values(ends);
  expect(places).toHaveLength(4);
  for (const place of places) expect(place, JSON.stringify(ends)).toBeCloseTo(places[0] as number, 0);

  /** Whether something around the table has to be scrolled sideways. */
  const scrolls = () =>
    table.evaluate((element) => {
      for (let at = element.parentElement; at && at !== document.body; at = at.parentElement)
        if (/auto|scroll/.test(getComputedStyle(at).overflowX)) return at.scrollWidth > at.clientWidth;
      return false;
    });
  expect(await scrolls()).toBe(false);
  await page.setViewportSize({ width: 360, height: 640 });
  expect(await scrolls()).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
