// S-006, AC-5, AC-6, AC-7 and AC-10: one source for the look, seen from outside. Works in a copy
// without Docker and without anything installed, because colours need neither.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
let folder;
let original;

before(() => {
  folder = mkdtempSync(join(tmpdir(), 'nawaina-look-'));
  original = join(folder, 'original');
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];
  const listed = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 26 }).stdout;
  for (const file of listed.split('\0').filter((path) => path && existsSync(join(root, path))))
    if (!/\.mp4$/.test(file)) cpSync(join(root, file), join(original, file));
});
after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5 }));

/** A project of its own for each test, so that all of them can run side by side. */
function project(name) {
  const copy = join(folder, name);
  cpSync(original, copy, { recursive: true });
  spawnSync('git', ['init', '--quiet'], { cwd: copy });
  const path = (file) => join(copy, file);
  return {
    read: (file) => readFileSync(path(file), 'utf8'),
    write(file, text) {
      mkdirSync(dirname(path(file)), { recursive: true });
      writeFileSync(path(file), text);
    },
    append: (file, text) => appendFileSync(path(file), text),
    files: (...patterns) =>
      globSync(patterns, { cwd: copy, exclude: (file) => /node_modules|[\\/]build$/.test(String(file)) }).map(
        (file) => file.replaceAll('\\', '/'),
      ),
    async run(...args) {
      const child = spawn(process.execPath, args, {
        cwd: copy,
        windowsHide: true,
        // A Docker that is not there.
        env: { ...process.env, NAWAINA_ONLY: '', BUILD_FOLDER: '', DOCKER_HOST: 'tcp://127.0.0.1:1' },
      });
      let output = '';
      for (const stream of [child.stdout, child.stderr])
        stream.setEncoding('utf8').on('data', (text) => {
          output += text;
        });
      return { code: await new Promise((done) => child.once('close', done)), output };
    },
  };
}
const GENERATE = ['scripts/generate.mjs', '--only', 'look'];
/** The part of `pnpm check` that needs nothing installed. It runs for every pull request. */
const CHECK = ['scripts/check-all.mjs', '--only', 'documents'];
const SOURCE = 'packages/brand/src/*.ts';

/** Changes a value in the source, wherever it is written there. */
function changeSource(copy, from, to) {
  const holders = copy.files(SOURCE).filter((file) => copy.read(file).includes(from));
  assert.equal(holders.length, 1, `${from} is in ${holders.length} files of the source`);
  copy.write(holders[0], copy.read(holders[0]).replaceAll(from, to));
}

const options = { concurrency: true };

test(
  'AC-5 a new `brand` reaches the web and the mobile apps without Docker, and nothing keeps the old one',
  options,
  async () => {
    const copy = project('new-brand');
    changeSource(copy, '#FFCF19', '#2BD9A8');
    const generated = await copy.run(...GENERATE);
    assert.equal(generated.code, 0, generated.output);

    const texts = copy
      .files('{apps,packages/web,packages/mobile}/**/*.{css,ts,tsx,html,dart,xml}')
      .filter((file) => !/(^|\/)(acceptance|test|integration_test)\//.test(file));
    const holding = (value) => texts.filter((file) => new RegExp(value, 'i').test(copy.read(file)));
    assert.deepEqual(holding('FFCF19'), []);
    const fresh = holding('2BD9A8');
    assert.ok(
      fresh.some((file) => /^packages\/web\/.*\.css$/.test(file)),
      fresh.join(),
    );
    assert.ok(
      fresh.some((file) => /^packages\/mobile\/.*\.dart$/.test(file)),
      fresh.join(),
    );

    const checked = await copy.run(...CHECK);
    assert.equal(checked.code, 0, checked.output);
  },
);

test(
  'AC-5 a source changed without generating fails the check, which says what to run',
  options,
  async () => {
    const copy = project('not-generated');
    changeSource(copy, '#FFCF19', '#2BD9A8');
    const { code, output } = await copy.run(...CHECK);
    assert.notEqual(code, 0);
    assert.match(output, /pnpm generate/);
    assert.match(output, /packages\/web\/\S+\.css/);
    assert.match(output, /packages\/mobile\/\S+\.dart/);
  },
);

test('AC-5 a generated file changed by hand fails the check and is named', options, async () => {
  const copy = project('by-hand');
  const css = copy.files('packages/web/**/*.css').find((file) => /FFCF19/i.test(copy.read(file)));
  assert.ok(css, 'no CSS file holds the yellow');
  copy.write(css, copy.read(css).replace(/FFCF19/i, 'FFCF18'));
  const { code, output } = await copy.run(...CHECK);
  assert.notEqual(code, 0);
  assert.ok(output.includes(css), output);
  assert.match(output, /pnpm generate/);
});

test(
  'AC-10 one changed point of the noon fails the check, on the web and on the phone',
  options,
  async () => {
    for (const [kind, pattern] of [
      ['web', 'packages/web/src/**/*.ts'],
      ['mobile', 'packages/mobile/lib/**/*.dart'],
    ]) {
      const copy = project(`other-noon-${kind}`);
      // The first curve of the approved symbol, packages/brand/logo/svg.
      const file = copy.files(pattern).find((path) => copy.read(path).includes('423.96'));
      assert.ok(file, `no ${kind} file holds the symbol`);
      copy.write(file, copy.read(file).replace('423.96', '424.96'));
      const { code, output } = await copy.run(...CHECK);
      assert.notEqual(code, 0);
      assert.ok(output.includes(file), output);
    }
  },
);

const BY_HAND = [
  ['apps/office/src/new.css', '.a {\n  color: #1a1920;\n}\n', 2],
  ['apps/office/src/named.css', '.a {\n  border: 1px solid red;\n}\n', 2],
  ['packages/web/src/function.css', '.a {\n\n  background: rgb(26 25 32 / 50%);\n}\n', 3],
  ['packages/web/src/size.css', '.a {\n  font-size: 1.5rem;\n}\n', 2],
  ['packages/web/src/shorthand.css', '.a {\n  font: 700 18px/1.4 Alexandria;\n}\n', 2],
  ['apps/admin/src/corner.css', '.a {\n  border-radius: 8px;\n}\n', 2],
  ['apps/admin/src/one-corner.css', '.a {\n  border-start-start-radius: 0.5rem;\n}\n', 2],
  ['apps/admin/src/New.tsx', "export const New = () => (\n  <p style={{ color: '#fff' }}>x</p>\n);\n", 2],
  ['apps/admin/src/Size.tsx', 'export const Size = () => (\n  <p style={{ fontSize: 14 }}>x</p>\n);\n', 2],
  ['packages/web/src/Mark.tsx', 'export const Mark = () => (\n  <path fill="orange" />\n);\n', 2],
  ['apps/customer-web/other.html', '<p\n  style="background: gold"\n>x</p>\n', 2],
  ['packages/mobile/lib/src/colour.dart', "import 'dart:ui';\nconst a = Color(0xFF1A1920);\n", 2],
  [
    'packages/mobile/lib/src/named.dart',
    "import 'package:material_ui/material_ui.dart';\nconst a = Colors.amber;\n",
    2,
  ],
  [
    'apps/captain/lib/size.dart',
    "import 'package:flutter/widgets.dart';\nconst a = TextStyle(fontSize: 16);\n",
    2,
  ],
  ['apps/captain/lib/corner.dart', "import 'dart:ui';\nconst a = Radius.circular(8);\n", 2],
  [
    'apps/customer/android/app/src/main/res/values/more.xml',
    '<resources>\n  <color name="a">#FFFFFF</color>\n</resources>\n',
    2,
  ],
  [
    'apps/customer/android/app/src/main/res/drawable/a.xml',
    '<layer-list>\n  <item android:drawable="@android:color/white" />\n</layer-list>\n',
    2,
  ],
];

test(
  'AC-6 every colour, font size and corner written by hand is named with its file and line',
  options,
  async () => {
    const copy = project('written-by-hand');
    for (const [file, text] of BY_HAND) copy.write(file, text);
    const { code, output } = await copy.run(...CHECK);
    assert.notEqual(code, 0);
    for (const [file, , line] of BY_HAND)
      assert.ok(output.includes(`${file}:${line}`), `${file}:${line}\n${output}`);
    assert.equal(output.match(/^.*\.(css|tsx|html|dart|xml):\d+/gm).length, BY_HAND.length, output);
  },
);

test('AC-6 what takes its values from the source passes', options, async () => {
  const copy = project('from-the-source');
  copy.write(
    'apps/office/src/good.css',
    '/* Not #1a1920, and no font-size: 3px. */\n.a {\n  color: var(--ink);\n  background: transparent;\n  border-radius: 0;\n  fill: currentcolor;\n  font: inherit;\n  white-space: nowrap;\n}\n',
  );
  const { code, output } = await copy.run(...CHECK);
  assert.equal(code, 0, output);
});

test(
  'AC-7 a pair that cannot be read fails the check, also when everything was generated',
  options,
  async () => {
    const copy = project('unreadable');
    // Secondary text by day: 3.0 on white.
    changeSource(copy, '#5E5E66', '#94949C');
    const generated = await copy.run(...GENERATE);
    assert.equal(generated.code, 0, generated.output);
    const { code, output } = await copy.run(...CHECK);
    assert.notEqual(code, 0);
    assert.match(output, /soft.*card.*day.*4\.5/);
  },
);
