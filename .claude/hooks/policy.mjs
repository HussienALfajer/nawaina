// What the guards refuse, as plain functions so that guards.test.mjs can check them without
// starting Claude Code. The guards see only the text of a command: they stop mistakes, not
// someone who is trying to get around them. Branch protection and backups do that.

/** Text that a command only quotes (a commit message, a heredoc body) must not trigger a rule. */
export function withoutQuotedText(command) {
  return command
    .replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n[ \t]*\2(?=\n|$|\))/g, ' ')
    .replace(/@(['"])\r?\n[\s\S]*?\r?\n\1@/g, ' ')
    .replace(
      /(\s(?:-m|-am|--message|--body|--title|-b|-t|--notes))(?:\s+|=)("(?:\\.|[^"\\])*"|'[^']*')/g,
      '$1 TEXT',
    );
}

const GIT = String.raw`\bgit(?:\.exe)?(?:\s+-[cC]\s+(?:"[^"]*"|'[^']*'|\S+))*\s+`;
const REST = String.raw`[^\n;&|]*`;
const END = String.raw`(?=["'\s;&|)]|$)`;
// Folders whose loss would take the history, the decisions or everything with them.
const PROTECTED = String.raw`["']?(?:\.[\\/])?(?:\.git|\.claude|docs|scripts|\*|\.|\.\.|~|\$HOME|\/|[A-Za-z]:|(?:[A-Za-z]:|\/[a-z])[\\/]nawaina)[\\/*]*${END}`;
const rule = (pattern, reason, flags = '') => ({ test: new RegExp(pattern, flags), reason });

const OVERWRITES =
  'this overwrites uncommitted changes for good. Undo your own edit in the file, or stash the changes.';
const MAIN_IS_MERGED = 'main changes only through a pull request whose check passed. Push your branch and open one.';

const COMMAND_RULES = [
  rule(
    `${GIT}push\\b${REST}\\s(?:--force(?!-with-lease)\\b|-[a-zA-Z]*f[a-zA-Z]*\\b|\\+\\S)`,
    'a forced push can erase work on the server. Push normally, or use --force-with-lease on your own slice branch.',
  ),
  rule(`${GIT}push\\b${REST}[\\s:/"'](?:main|master)${END}`, MAIN_IS_MERGED),
  rule(`${GIT}push\\b${REST}\\s--(?:all|mirror|branches)${END}`, MAIN_IS_MERGED),
  rule(
    `${GIT}reset\\b${REST}--hard\\b`,
    'this throws away uncommitted work for good. Commit or stash it first, or use `git reset --keep`.',
  ),
  rule(
    `${GIT}clean\\b${REST}\\s-[a-zA-Z]*f`,
    'this deletes untracked files for good. List them with `git clean -n` and delete the ones you created by name.',
  ),
  rule(`${GIT}checkout\\b${REST}\\s(?:--\\s|-f${END}|--force${END}|\\.${END})`, OVERWRITES),
  // `git checkout HEAD file` and `git checkout file.md` overwrite the file as well.
  rule(`${GIT}checkout[ \\t]+(?!-)\\S+[ \\t]+(?![-\\d>&|;])\\S`, OVERWRITES),
  rule(`${GIT}checkout[ \\t]+(?!-)[^\\s;&|]*\\.[a-z]{1,5}${END}`, OVERWRITES),
  rule(`${GIT}restore\\b(?!${REST}\\s(?:--staged|-S)${END})${REST}[ \\t][^\\s;&|]`, OVERWRITES),
  rule(`${GIT}restore\\b${REST}\\s(?:--worktree|-W)${END}`, OVERWRITES),
  rule(`${GIT}switch\\b${REST}\\s(?:-f|--force|--discard-changes)${END}`, OVERWRITES),
  rule(`${GIT}stash\\s+(?:drop|clear)\\b`, 'a dropped stash may be the only copy of the work. Leave it and tell the owner.'),
  rule(
    `${GIT}(?:commit|push|merge)\\b${REST}--no-verify\\b`,
    'the checks exist to be passed. Fix the cause, or tell the owner why the check is wrong.',
  ),
  rule(
    String.raw`\bgh(?:\.exe)?\s+pr\s+merge\b|\bgh(?:\.exe)?\s+api\b[^\n;&|]*\/merge\b`,
    'a direct merge does not wait for the check. Turn on auto-merge instead, as docs/process/workflow.md describes (D-012).',
  ),
  rule(
    String.raw`\bgh(?:\.exe)?\s+repo\s+(?:delete\b|edit\b[^\n;&|]*--visibility|create\b[^\n;&|]*--public)`,
    'only the owner deletes a repository or makes it public.',
  ),
  rule(
    `\\b(?:rm|Remove-Item|rmdir|rd)\\b(?=${REST}\\s(?:-[a-z]*r|--recursive|/s\\b))${REST}\\s${PROTECTED}`,
    'this deletes the project, its history or its documents. Delete the exact files you created, by name.',
    'i',
  ),
  rule(
    String.raw`\bdocker(?:\.exe)?\s+(?:volume\s+(?:rm|prune)|system\s+prune\b[^\n;&|]*--volumes|compose\b[^\n;&|]*\bdown\b[^\n;&|]*\s(?:-v|--volumes)\b)`,
    'this deletes database volumes, and other projects on this machine use Docker too. Ask the owner, naming the volume.',
  ),
  rule(
    String.raw`\b(?:drop\s+(?:database|schema)\b|truncate\s+(?:table\s+)?\w|dropdb\b|migrate[\s:]+reset\b|(?:db|schema):drop\b)|--force-reset\b`,
    'this destroys data for good. Use a disposable test database created by the test itself, or ask the owner.',
    'i',
  ),
];

const SWITCH = new RegExp(
  `${GIT}(?:switch|checkout)[ \\t]+(?:(?:-[cCbBt]|--create|--force-create|--track|--orphan)[ \\t]+)?([^-\\s;&|][^\\s;&|]*)`,
  'g',
);

/** The branch a command line is on when it reaches `index`, after the switches before it. */
function branchAt(text, index, branch) {
  let at = branch;
  for (const [, name] of text.slice(0, index).matchAll(SWITCH)) at = name;
  return at;
}

/** `git push`, `git push origin` and `git push origin HEAD` send the current branch. */
function pushesCurrentBranch(args) {
  const words = args.replace(/\s\d*>.*$/, '').split(/\s+/).filter(Boolean);
  if (words.some((word) => ['--tags', '--delete', '-d'].includes(word))) return false;
  const names = words.filter((word) => !word.startsWith('-'));
  return names.length < 2 || names.slice(1).some((name) => name === 'HEAD' || name === '@');
}

function checkMain(action, args) {
  if (action === 'push') return pushesCurrentBranch(args) ? MAIN_IS_MERGED : null;
  if (action === 'merge') {
    return /\sorigin\/(?:main|master)\b|\s--abort\b/.test(args)
      ? null
      : 'nothing is merged into main here. Push the branch and open a pull request; it merges when its check passes.';
  }
  return 'nothing is committed to main directly. Create a branch first: `git switch -c s-000-name`.';
}

/**
 * The reason to refuse a shell command, or null.
 * @param {string} command
 * @param {{ branch?: string | null }} [context] the current branch, null when it is not known
 */
export function checkCommand(command, { branch = null } = {}) {
  const text = withoutQuotedText(command);
  for (const { test, reason } of COMMAND_RULES) if (test.test(text)) return reason;
  const actions = new RegExp(`${GIT}(commit|cherry-pick|revert|am|merge|push)(?![\\w-])(${REST})`, 'g');
  for (const { 1: action, 2: args, index } of text.matchAll(actions)) {
    if (!['main', 'master'].includes(branchAt(text, index, branch))) continue;
    const reason = checkMain(action, args);
    if (reason) return reason;
  }
  return null;
}

const isMigration = (path) => /(^|\/)migrations\/.+/i.test(path);
const isAcceptanceTest = (path) => /(^|\/)acceptance\/.+/i.test(path);

/** Whether a rule may apply, so that Git is asked about no other file. */
export const isGuarded = (path) => isMigration(path) || isAcceptanceTest(path);

/**
 * What to do with an edit: `{ decision: 'deny' | 'ask', reason }` or null.
 * @param {string} path relative to the repository root, with forward slashes
 * @param {{ committed: boolean, inMain: boolean, comparable: boolean, movedFrom: string[], changed: string[] }} history
 *   as `historyOf` in io.mjs gives it
 */
export function checkEdit(path, { committed, inMain, comparable, movedFrom, changed }) {
  if (isMigration(path) && (inMain || movedFrom.some(isMigration))) {
    return {
      decision: 'deny',
      reason: 'this migration is already merged and may have run on real data. Write a new migration instead.',
    };
  }
  // On its own branch a slice may correct its test while the criterion stays word for word the same;
  // spec-reviewer compares it with its first version (D-040). A branch that changed or removed a
  // merged test may have moved parts of it to another file, however different that looks, so there every
  // test asks. So does every one in a copy that cannot be compared with main.
  const mayBeMerged = committed && (!comparable || changed.some(isAcceptanceTest));
  if (isAcceptanceTest(path) && (inMain || mayBeMerged)) {
    return {
      decision: 'ask',
      reason: `اختبار قبول معتمد، وتعديله يغيّر معنى «انتهى»: ${path}`,
    };
  }
  return null;
}
