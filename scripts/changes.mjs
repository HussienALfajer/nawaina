// Which parts of the check a change needs, and whether all of them ended well.
//   node scripts/changes.mjs           prints `run=[…]` for GitHub, from what the pull request changes
//   node scripts/changes.mjs verdict   fails unless every part that was needed succeeded
// Used by .github/workflows/check.yml. A change on main always runs everything (D-037), and the virtual
// iPhone runs only there, because every pull request had to wait for it alone (D-056).
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

export const PARTS = ['documents', 'server', 'web', 'commands', 'mobile', 'phone', 'iphone'];

/** What waits for main. A failure there is repaired before anything else is built. */
export const AFTER_MERGE = ['iphone'];
/** Everything that a pull request can run. */
export const BEFORE_MERGE = PARTS.filter((part) => !AFTER_MERGE.includes(part));

/** Only what is named here runs less. A file that no line knows runs everything. */
const NARROW = [
  // A test in packages/brand compares the colours of this one with the source.
  { files: /^docs\/specs\/M0\.3-design-system\.md$/, parts: ['documents', 'web'] },
  // `documents` reads these, and no other part does. Not all of docs/: Biome reads what is code there.
  { files: /^\.claude\/|\.md$|^docs\/.*\.pdf$/, parts: ['documents'] },
  // No mobile app contains any of this.
  {
    files: /^(apps\/(admin|agent|office|customer-web)|packages\/web)\//,
    parts: ['documents', 'server', 'web', 'commands'],
  },
];

/** What a pull request runs.
 * @param {string[]} files what changed, with forward slashes */
export function partsFor(files) {
  // Nothing changed means that the question went wrong, not that nothing needs a check.
  if (files.length === 0) return BEFORE_MERGE;
  const wanted = new Set(
    files.flatMap((file) => NARROW.find(({ files }) => files.test(file))?.parts ?? BEFORE_MERGE),
  );
  return BEFORE_MERGE.filter((part) => wanted.has(part));
}

/**
 * What is wrong, in words. GitHub counts a skipped job as passed, and skips a job when one before
 * it failed, so a part may be missing only when the change did not need it.
 * @param {Record<string, { result: string, outputs?: { run?: string } }>} needs
 */
export function problems({ changes, ...parts }) {
  if (changes?.result !== 'success') return [`changes: ${changes?.result ?? 'missing'}`];
  // GitHub leaves out an output that is empty. Without the answer nobody knows what may be missing.
  if (!changes.outputs?.run) return ['changes: did not say which parts are needed'];
  const run = JSON.parse(changes.outputs.run);
  const missing = [...new Set([...run, 'documents'])].filter((part) => !(part in parts));
  return [
    ...missing.map((part) => `${part}: missing`),
    ...Object.entries(parts)
      .filter(
        ([part, { result }]) =>
          result !== 'success' && !(result === 'skipped' && part !== 'documents' && !run.includes(part)),
      )
      .map(([part, { result }]) => `${part}: ${result}`),
  ];
}

/** A pull request is checked as the merge of both sides; its first parent is main. */
function changedFiles() {
  // Without renames, so that a file moved into docs/ also counts where it was taken from.
  const args = ['diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD'];
  const { status, stdout, stderr } = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 2 ** 28,
  });
  if (status !== 0) throw new Error(`git diff failed: ${stderr}`);
  return stdout.split('\0').filter(Boolean);
}

if (import.meta.main) {
  if (process.argv[2] === 'verdict') {
    const needs = JSON.parse(process.env.NEEDS);
    for (const [part, { result }] of Object.entries(needs)) console.log(`${part}: ${result}`);
    const wrong = problems(needs);
    if (wrong.length > 0) {
      console.error(`✗ Not every part ended in success: ${wrong.join(', ')}`);
      process.exitCode = 1;
    }
  } else {
    const parts = process.env.GITHUB_EVENT_NAME === 'pull_request' ? partsFor(changedFiles()) : PARTS;
    console.log(`run=${JSON.stringify(parts)}`);
  }
}
