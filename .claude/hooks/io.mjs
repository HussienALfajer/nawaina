// Reading the hook event, asking Git, and answering Claude Code.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';

class Blocked extends Error {}

/** Refuses the tool call; Claude reads the reason. */
export function block(reason) {
  throw new Blocked(reason);
}

/** Runs a guard. Exit code 2 refuses the call, and an unexpected error refuses it too. */
export async function run(guard) {
  try {
    await guard();
  } catch (error) {
    const text = error instanceof Blocked ? error.message : `the guard itself failed: ${error?.message ?? error}`;
    process.stderr.write(`Refused by the project guard: ${text}\n`);
    process.exitCode = 2;
  }
}

export async function readEvent() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  return JSON.parse(raw);
}

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

/** The repository a path belongs to; the path's folder may not exist yet. */
export function repoRoot(folder) {
  let at = folder;
  while (!existsSync(at)) {
    const up = dirname(at);
    if (up === at) return null;
    at = up;
  }
  return git(['rev-parse', '--show-toplevel'], at);
}

/** The branch, or null outside a repository and before its first commit. */
export function currentBranch(cwd) {
  if (git(['rev-parse', '--verify', 'HEAD'], cwd) === null) return null;
  return git(['symbolic-ref', '--short', 'HEAD'], cwd);
}

const existsIn = (ref, path, root) => git(['cat-file', '-e', `${ref}:${path}`], root) !== null;
function changes(args, base, root) {
  const names = git(['diff', '-z', ...args, base, 'HEAD'], root);
  if (names === null) throw new Error('git diff failed');
  return names.split('\0');
}

/**
 * What Git knows about a file: is it committed, is it on `main` or was it when this branch began,
 * can this branch be compared with `main` at all, and which files of `main` did it move here, change or delete.
 */
export function historyOf(path, root) {
  const refs = ['main', 'origin/main'];
  // All of them: after merges in both directions there can be two, and only one may have the file.
  const bases = refs.flatMap((ref) => (git(['merge-base', '--all', ref, 'HEAD'], root) ?? '').split('\n')).filter(Boolean);
  const history = {
    committed: existsIn('HEAD', path, root),
    inMain: [...refs, ...bases].some((ref) => existsIn(ref, path, root)),
    comparable: bases.length > 0,
    movedFrom: [],
    changed: [],
  };
  if (history.inMain || !history.committed) return history;
  for (const base of new Set(bases)) {
    // Status, old name, new name, and again.
    const moves = changes(['-M', '--diff-filter=R', '--name-status'], base, root);
    history.movedFrom.push(...moves.filter((_, at) => at % 3 === 1 && moves[at + 1] === path));
    history.changed.push(...changes(['--no-renames', '--diff-filter=DM', '--name-only'], base, root).filter(Boolean));
  }
  return history;
}
