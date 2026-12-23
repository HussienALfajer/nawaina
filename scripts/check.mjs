// node scripts/check.mjs
// Checks what this repository holds today: the documents, the Claude Code setup and its guards.
// No dependencies. When application code exists, the project's full check includes this one.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const problem = (file, text) => problems.push(`${file}: ${text}`);
const read = (file) => readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n');
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `F${String(from + i).padStart(3, '0')}`);

function filesUnder(folder) {
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = folder ? `${folder}/${entry.name}` : entry.name;
    if (['.git', 'node_modules', 'worktrees', 'state', 'build', 'dist', '.dart_tool'].includes(entry.name)) return [];
    return entry.isDirectory() ? filesUnder(path) : [path];
  });
}

const files = filesUnder('');
const documents = files.filter((file) => file.endsWith('.md'));
const ours = documents.filter((file) => !file.startsWith('docs/research/'));
const withoutCode = (text) => text.replace(/^```[\s\S]*?^```/gm, '').replace(/`[^`\n]*`/g, '');

/** The anchors GitHub gives to the headings of a document. */
const anchors = (text) =>
  [...text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^#+ (.+)$/gm)].map(([, heading]) =>
    heading.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-'),
  );

// 1. Links inside the repository lead somewhere, and tables keep their columns.
for (const file of documents) {
  const text = withoutCode(read(file));
  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z][a-z+.-]*:/i.test(target)) continue;
    const [path, anchor] = decodeURIComponent(target).split('#');
    const full = path ? resolve(root, dirname(file), path) : join(root, file);
    if (!existsSync(full)) problem(file, `broken link: ${target}`);
    else if (anchor && full.endsWith('.md') && !anchors(readFileSync(full, 'utf8')).includes(anchor)) {
      problem(file, `no such heading: ${target}`);
    }
  }
  let columns = 0;
  text.split('\n').forEach((line, index) => {
    const cells = line.startsWith('|') ? line.replace(/\\\|/g, '').split('|').length - 2 : 0;
    if (columns && cells && cells !== columns) problem(file, `line ${index + 1}: ${cells} table columns instead of ${columns}`);
    columns = cells;
  });
}

// 2. All 144 features are in both lists, in order, and each has exactly one place in the roadmap.
const all = range(1, 144);
//    The approved wording never changes; a changed decision is recorded in docs/decisions.md.
const APPROVED = 'e8c32c55ddaa3baaacbf3ac191e8a27a0d4f20fe79c2a2530d95d68fa98774d3';
const approved = createHash('sha256').update(read('docs/product/approved-features.ar.md')).digest('hex');
if (approved !== APPROVED) problem('docs/product/approved-features.ar.md', 'the approved wording was changed');
const arabic = [...read('docs/product/approved-features.ar.md').matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1]));
if (arabic.join() !== all.map((_, i) => i + 1).join()) problem('docs/product/approved-features.ar.md', 'is not the 144 approved rows in order');
const catalogue = [...read('docs/product/features.md').matchAll(/^\| (F\d{3}) \|/gm)].map((m) => m[1]);
if (catalogue.join() !== all.join()) problem('docs/product/features.md', 'is not F001 to F144 in order');

const milestones = [...read('docs/roadmap.md').matchAll(/^\| (M\d\.\d)[^|]*\|[^|]*\|([^|]*)\|([^|]*)\|/gm)];
const placed = new Map();
for (const [, milestone, features, done] of milestones) {
  const planned = features.match(/F\d{3}/g) ?? [];
  for (const id of planned) placed.set(id, [...(placed.get(id) ?? []), milestone]);
  for (const id of done.match(/F\d{3}/g) ?? []) {
    if (!planned.includes(id)) problem('docs/roadmap.md', `${id} is done in ${milestone} but not planned there`);
  }
}
for (const id of all) {
  const where = placed.get(id) ?? [];
  if (where.length !== 1) problem('docs/roadmap.md', `${id} is in ${where.length ? where.join(' and ') : 'no milestone'}`);
}

// 3. Every ID that is cited is defined once.
const known = new Set(all);
const define = (file, pattern) => {
  for (const [, id] of read(file).matchAll(pattern)) {
    if (known.has(id)) problem(file, `${id} is defined twice`);
    known.add(id);
  }
};
for (const file of ours.filter((f) => f.startsWith('docs/domain/'))) define(file, /^\| ((?:INV|RIDE|CAP|COACH|TRVL|CO|MON|LAW)-\d+|L-\d\d) \|/gm);
define('docs/open-questions.md', /^\| ((?:Q|U)-\d\d) \|/gm);
define('docs/decisions.md', /^\| (D-\d{3}) \|/gm);
define('docs/roadmap.md', /^\| (M\d\.\d)\b/gm);
for (const file of files) {
  const name = /^docs\/(?:architecture\/adr\/(\d{4})|slices\/(S-\d{3}))-/.exec(file);
  if (name) known.add(name[1] ? `ADR-${name[1]}` : name[2]);
}
const templates = /_template\.md$|\.claude\/skills\/|process\/workflow\.md$|guide\//;
for (const file of ours) {
  const cited = read(file).match(/\b(?:F\d{3}|(?:INV|RIDE|CAP|COACH|TRVL|CO|MON|LAW)-\d+|[QLU]-\d\d|D-\d{3}|S-\d{3}|M\d\.\d|ADR-\d{4})\b/g) ?? [];
  for (const id of new Set(cited)) {
    if (known.has(id) || (templates.test(file) && /^(?:S-|F000|M0\.0|.*-0$)/.test(id))) continue;
    if (id.startsWith('S-') && file === 'docs/roadmap.md') continue; // the example in its introduction
    problem(file, `${id} is cited but not defined`);
  }
}

// 4. The Claude Code setup is readable, and what loads in every session stays small.
const settings = JSON.parse(read('.claude/settings.json'));
for (const groups of Object.values(settings.hooks ?? {})) {
  for (const hook of groups.flatMap((group) => group.hooks)) {
    for (const arg of hook.args ?? []) {
      const path = arg.replace('${CLAUDE_PROJECT_DIR}/', '');
      if (path !== arg && !existsSync(join(root, path))) problem('.claude/settings.json', `missing hook script ${path}`);
    }
    if (hook.onFailure !== 'block') problem('.claude/settings.json', 'a guard must use "onFailure": "block"');
  }
}
const frontmatter = (file) => {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(read(file));
  if (!match) problem(file, 'has no frontmatter on its first line');
  return Object.fromEntries([...(match?.[1] ?? '').matchAll(/^([\w-]+):[ \t]*(.*)$/gm)].map((m) => [m[1], m[2]]));
};
for (const file of files.filter((f) => /^\.claude\/(?:skills\/[^/]+\/SKILL|agents\/[^/]+)\.md$/.test(f))) {
  const { name, description = '' } = frontmatter(file);
  const expected = file.includes('/skills/') ? file.split('/')[2] : file.split('/').pop().replace('.md', '');
  if (name !== expected) problem(file, `name is "${name}", expected "${expected}"`);
  if (!description || description.length > 1000) problem(file, 'needs a description of at most 1000 characters');
  if (/^[^"'].*: /.test(description)) problem(file, 'a colon and space in an unquoted description breaks the frontmatter');
}
for (const file of files.filter((f) => /^\.claude\/rules\/.*\.md$/.test(f))) {
  if (!('paths' in frontmatter(file))) problem(file, 'has no paths, so it would load in every session');
}
const limits = { 'CLAUDE.md': 80, 'REVIEW.md': 40 };
for (const [file, limit] of Object.entries(limits)) {
  const lines = read(file).split('\n').length;
  if (lines > limit) problem(file, `${lines} lines; the limit is ${limit}. Move detail to docs/ or a skill`);
}

// 5. Nothing that looks like a secret is in a file Git would keep.
const secret = /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:sk-ant-|ghp_|github_pat_|AKIA)[A-Za-z0-9_-]{16,}/;
for (const file of files.filter((f) => /\.(?:md|m?js|ts|tsx|json|ya?ml|dart|sql|env\.example)$/.test(f))) {
  if (secret.test(read(file))) problem(file, 'contains something that looks like a secret');
}

// 6. The guards do what they promise.
const tests = files.filter((f) => /^\.claude\/hooks\/.*\.test\.mjs$/.test(f));
const run = spawnSync(process.execPath, ['--test', ...tests], { cwd: root, encoding: 'utf8' });
if (run.status !== 0) problem('.claude/hooks', `guard tests failed\n${run.stdout.slice(-3000)}${run.stderr}`);
const passed = /pass (\d+)/.exec(run.stdout)?.[1] ?? '?';

if (problems.length) {
  console.error(problems.map((text) => `✗ ${text}`).join('\n'));
  console.error(`\n${problems.length} problem(s) in ${relative(process.cwd(), root) || '.'}`);
  process.exit(1);
}
console.log(`✓ ${documents.length} documents, ${known.size} IDs, 144 features in ${new Set([...placed.values()].flat()).size} milestones, ${passed} guard tests`);
