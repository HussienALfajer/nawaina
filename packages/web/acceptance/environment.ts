// S-007: the page of pieces as `pnpm start` serves it. It needs no server and no database, so each
// worker starts only Vite.
import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { freePort } from '@nawaina/test-environment';
import { test as base, expect, type Page } from '@playwright/test';

export const root = resolve(import.meta.dirname, '../../..');
export const readShared = (name: string) =>
  JSON.parse(readFileSync(resolve(root, `packages/mobile/acceptance/${name}`), 'utf8'));

export type Application = 'admin' | 'agent' | 'office' | 'customer-web';

/** The development version of an application, which is what `pnpm start` runs. */
export async function serve(application: Application): Promise<{ url: string; stop: () => Promise<void> }> {
  const port = await freePort();
  // Its own place for the packages that it prepares. Several start at once, and in a common one each replaces
  // the files that another is serving: a page then stays empty for ever.
  const folder = `${process.env.BUILD_FOLDER ?? 'build'}/pieces-${port}`;
  const cwd = resolve(root, 'apps', application);
  const child: ChildProcess = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--bypass-lock'], {
    cwd,
    env: {
      ...process.env,
      [`${application.toUpperCase().replace('-', '_')}_PORT`]: String(port),
      SERVER_PORT: '1',
      BUILD_FOLDER: folder,
    },
    stdio: 'ignore',
    windowsHide: true,
  });
  const url = `http://127.0.0.1:${port}`;
  await expect
    .poll(async () => (await fetch(url).catch(() => undefined))?.ok, { timeout: 60_000 })
    .toBe(true);
  const stop = async () => {
    child.kill('SIGKILL');
    await once(child, 'exit');
    await rm(resolve(cwd, folder), { recursive: true, force: true, maxRetries: 5 });
  };
  return { url, stop };
}

export const test = base.extend<{ pieces: (query?: string) => Promise<void> }, { site: string }>({
  site: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the first argument
    async ({}, use) => {
      const { url, stop } = await serve('admin');
      await use(url);
      await stop();
    },
    { scope: 'worker', timeout: 90_000 },
  ],
  pieces: async ({ page, site }, use) => {
    await use(async (query = '') => {
      await page.goto(`${site}/pieces${query}`);
      // Long, because the development server translates the files when somebody first asks for them.
      await expect(page.getByRole('heading', { level: 1, name: 'صفحة القطع' })).toBeVisible({
        timeout: 30_000,
      });
      await page.evaluate(() => document.fonts.ready);
    });
  },
});

/** One state of a piece on the page: a figure with its name, in the part of the piece. */
export const state = (page: Page, piece: string, name: string) =>
  page.getByRole('region', { name: piece, exact: true }).getByRole('figure', { name, exact: true });

export const rgb = (hex: string) =>
  `rgb(${[1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(', ')})`;

/** By hand from the approved spec. */
export const SPEC = {
  light: { ground: '#F2F4F5', ink: '#1A1920', bone: '#E3E5E9', bad: '#B3261F' },
  dark: { ground: '#16151B', ink: '#F4F4F6', bone: '#373643', bad: '#FF9A93' },
};

/** The states of the spec, for each piece. The phone has the same, without the table. */
export const STATES: Record<string, string[]> = {
  الزر: ['رئيسي', 'على الأصفر', 'ثانوي', 'خطر', 'اتصال', 'هادئ', 'تحميل', 'قبل الاختيار', 'بلا إنترنت'],
  'زر السحب': ['عادي', 'خطأ', 'بلا إنترنت', 'قبل الاختيار', 'انتظار كابتن'],
  'حقل الكتابة': ['فارغ', 'مكتوب', 'يبحث', 'خطأ', 'بلا إنترنت'],
  'بطاقة الاختيار': ['عادي', 'تحميل', 'خطأ', 'بلا إنترنت', 'فارغ'],
  'سطر القائمة': ['عادي', 'تحميل', 'خطأ', 'بلا إنترنت', 'فارغ'],
  التنبيه: ['معلومة', 'نجاح', 'تحذير', 'خطأ', 'بلا إنترنت'],
  الورقة: ['عادي', 'تحميل', 'خطأ', 'بلا إنترنت', 'فارغ'],
  التذكرة: ['جاهزة', 'بلا إنترنت', 'ملغاة', 'تحميل', 'خطأ', 'فارغ', 'حجز غير مدفوع'],
  المقعد: [
    'فارغ',
    'اخترته',
    'محجوز لرجل',
    'محجوز لامرأة',
    'محجوز مؤقتًا',
    'لا يُباع هنا',
    'تحميل',
    'سبقك أحد',
    'بلا إنترنت',
  ],
  البولمان: ['30 مقعدًا', '35 مقعدًا', '45 مقعدًا', 'تحميل', 'سبقك أحد', 'بلا إنترنت', 'فارغ'],
  الجدول: ['عادي'],
  'شريط التبويب': ['عادي'],
  النون: ['تحميل', 'على الأصفر', 'انتظار كابتن'],
};
