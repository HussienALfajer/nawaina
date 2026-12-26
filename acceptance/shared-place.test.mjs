// AC-3: the three web applications take their texts and time limits from one place. That all three
// show these texts is proved in the browser, in the acceptance folder of each application.
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const files = globSync('{apps,packages}/**/*.{ts,tsx,js,mjs,json,html}', {
  cwd: root,
  exclude: (path) => /(^|[\\/])(node_modules|dist|build|acceptance|test|generated)$/.test(String(path)),
}).map((path) => ({ path, text: readFileSync(resolve(root, path), 'utf8') }));

const places = (pattern) => files.filter(({ text }) => pattern.test(text)).map(({ path }) => path);

for (const text of [
  'تُفتح الصفحة الآن… إن بقيت هكذا فأعد تحميلها.',
  'قريبًا',
  'تعذّر الوصول إلى نوينا. تحقق من الإنترنت ثم أعد المحاولة.',
  'نوينا تعمل، لكن حفظ الطلب تعذّر الآن. أعد المحاولة بعد قليل.',
  'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأرسل لنا هذا الرمز',
]) {
  test(`AC-3 one place holds «${text}»`, () => {
    // «قريبًا» also stands inside other sentences, which do not count.
    const found = places(new RegExp((text === 'قريبًا' ? '"' : '') + RegExp.escape(text)));
    assert.equal(found.length, 1, found.join());
  });
}

test('AC-3 one place holds the time limit', () => {
  const found = places(/\b15_?000\b/).filter((path) => !/apps[\\/]server|test-environment/.test(path));
  assert.equal(found.length, 1, found.join());
});
