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

/** Whether this branch moved the file here from another path, which `ref` has. */
export function movedSince(ref, path, root) {
  const moved = git(['diff', '-M', '-z', '--diff-filter=R', '--name-only', `${ref}...HEAD`], root);
  return moved !== null && moved.split('\0').includes(path);
}

export function existsIn(ref, path, root) {
  return git(['cat-file', '-e', `${ref}:${path}`], root) !== null;
}
