// node --test .claude/hooks/guards.test.mjs (also run by scripts/check.mjs)
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkCommand, checkEdit } from './policy.mjs';

const REFUSED = [
  'git push --force origin s-001',
  'git push -f',
  'git push -uf origin s-001',
  'git push origin +s-001',
  'git push origin main',
  'git push -u origin main',
  'git push origin HEAD:main',
  'git push origin HEAD:refs/heads/main',
  'git -C D:/nawaina push origin main',
  'git reset --hard',
  'git reset --hard HEAD~1',
  'git -c core.autocrlf=false reset --hard',
  'npm test && git reset --hard',
  'git clean -fd',
  'git clean -xdf',
  'git checkout -- .',
  'git checkout -- docs/a.md',
  'git checkout .',
  'git restore .',
  'git restore -- docs/a.md',
  'git stash drop',
  'git stash clear',
  'git commit --no-verify -m "x"',
  'gh pr merge 12 --squash',
  'gh api repos/o/r/pulls/3/merge -X PUT',
  'gh repo delete o/r --yes',
  'gh repo edit --visibility public',
  'docker compose down -v',
  'docker compose -f x.yml down --volumes',
  'docker volume rm data',
  'docker volume prune -f',
  'psql -c "DROP DATABASE nawaina"',
  'psql -c "truncate table rides"',
];

const ALLOWED = [
  'git push',
  'git push -u origin s-001-main-menu',
  'git push origin s-004-fix',
  'git push --force-with-lease origin s-001',
  'git push --follow-tags',
  'git reset --keep HEAD~1',
  'git clean -n',
  'git checkout -b s-002',
  'git checkout main',
  'git switch main',
  'git restore --staged docs/a.md',
  'git restore --staged .',
  'git stash',
  'git stash pop',
  'git commit -m "explain why git reset --hard is refused"',
  "git commit -m 'never git push --force'",
  'git commit -F - <<\'EOF\'\nDo not run git clean -fd\nor DROP DATABASE\nEOF',
  "git commit -m @'\nrefuse git reset --hard\n'@",
  'gh pr create --title "Refuse gh pr merge" --body "see git push --force"',
  'gh pr view 12',
  'docker compose up -d',
  'docker compose down',
  'grep -rn "force" docs',
  'node scripts/check.mjs',
];

// Found by a review on 2026-12-24: these went through.
REFUSED.push(
  'git push origin "main"',
  'git push origin main; echo done',
  'git push --all',
  'git push --mirror origin',
  'git restore docs/a.md',
  'git restore --staged --worktree docs/a.md',
  'git checkout -f',
  'git checkout HEAD docs/a.md',
  'git checkout docs/a.md',
  'git switch --discard-changes s-002',
  'gh repo create nawaina --public',
  'rm -rf docs',
  'rm -rf ./.git',
  'rm -r -f .',
  'rm -rf D:/nawaina',
  'Remove-Item -Recurse -Force .\\docs',
  'Remove-Item docs -Recurse',
  'dropdb nawaina',
  'npx prisma migrate reset --force',
  'git switch main && git commit -m "x"',
  'git checkout main && git merge s-001',
);
ALLOWED.push(
  'git push origin HEAD',
  'git checkout main 2>&1',
  'git checkout main\ngit pull --ff-only',
  'git checkout -b s-002 origin/main',
  'git restore -S docs/a.md',
  'git merge origin/main',
  'git merge-base main HEAD',
  'gh repo create nawaina --private --source=. --push',
  'rm -rf node_modules',
  'rm -rf apps/web/dist',
  'rm docs/slices/S-009-old.md',
  'Remove-Item -Recurse -Force build',
);

for (const command of REFUSED) {
  test(`refused: ${command}`, () => assert.ok(checkCommand(command, { branch: 's-001' })));
}
for (const command of ALLOWED) {
  test(`allowed: ${command.split('\n')[0]}`, () =>
    assert.equal(checkCommand(command, { branch: 's-001' }), null));
}

const REFUSED_ON_MAIN = [
  'git commit -m "x"',
  'git cherry-pick abc123',
  'git revert HEAD',
  'git merge s-004-seat-hold',
  'git push',
  'git push origin',
  'git push -u origin HEAD',
  'git push origin HEAD 2>&1',
  'git add -A && git commit -m "x" && git push',
];
const ALLOWED_ON_MAIN = [
  'git switch -c s-003 && git commit -m "x"',
  'git switch -c s-003 && git push -u origin HEAD',
  'git pull --ff-only',
  'git merge --ff-only origin/main',
  'git push origin --delete s-004',
  'git push origin s-004',
  'git push --tags',
  'git log --oneline -8',
];
for (const command of REFUSED_ON_MAIN) {
  test(`refused on main: ${command}`, () => assert.ok(checkCommand(command, { branch: 'main' })));
}
for (const command of ALLOWED_ON_MAIN) {
  test(`allowed on main: ${command}`, () => assert.equal(checkCommand(command, { branch: 'main' }), null));
}

test('the first commit of a new repository is allowed', () => {
  assert.equal(checkCommand('git commit -m "first"', { branch: null }), null);
});

test('edits: merged migrations are refused, merged acceptance tests ask, the rest is free', () => {
  const merged = { committed: true, inMain: true, comparable: true, movedFrom: [], changed: [] };
  const onBranch = { ...merged, inMain: false };
  assert.equal(checkEdit('server/migrations/0001_init.sql', merged).decision, 'deny');
  assert.equal(checkEdit('server/migrations/0002_new.sql', onBranch), null);
  assert.equal(checkEdit('server/test/acceptance/seat.test.ts', merged).decision, 'ask');
  assert.equal(checkEdit('server/test/acceptance/seat.test.ts', onBranch), null);
  assert.equal(checkEdit('docs/roadmap.md', merged), null);
});

// The real scripts, started the way Claude Code starts them.
const here = dirname(fileURLToPath(import.meta.url));
let repo;
const start = (script, event) => {
  const input = typeof event === 'string' ? event : JSON.stringify(event);
  return spawnSync(process.execPath, [join(here, script)], { input, encoding: 'utf8' });
};

before(() => {
  repo = mkdtempSync(join(tmpdir(), 'nawaina guard '));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {
      cwd: repo,
      stdio: 'ignore',
    });
  git('init', '-b', 'main');
  mkdirSync(join(repo, 'migrations'));
  mkdirSync(join(repo, 'acceptance'));
  writeFileSync(join(repo, 'migrations', '1.sql'), 'select 1;');
  writeFileSync(join(repo, 'acceptance', 'a.test.ts'), '//');
  git('add', '.');
  git('commit', '-m', 'first');
});
after(() => rmSync(repo, { recursive: true, force: true }));

test('guard-command blocks with exit code 2 and says why', () => {
  const result = start('guard-command.mjs', { cwd: repo, tool_input: { command: 'git commit -m "x"' } });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /committed to main/);
});

test('guard-command lets a harmless command through in silence', () => {
  const result = start('guard-command.mjs', { cwd: repo, tool_input: { command: 'git status' } });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
});

test('guards refuse the call when they cannot read the event', () => {
  assert.equal(start('guard-command.mjs', 'not json').status, 2);
  assert.equal(start('guard-edit.mjs', '').status, 2);
});

test('guard-edit refuses a merged migration given as an absolute path', () => {
  const result = start('guard-edit.mjs', {
    cwd: repo,
    tool_input: { file_path: join(repo, 'migrations', '1.sql') },
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /new migration/);
});

test('guard-edit asks in Arabic before a merged acceptance test changes', () => {
  const result = start('guard-edit.mjs', {
    cwd: repo,
    tool_input: { file_path: join(repo, 'acceptance', 'a.test.ts') },
  });
  assert.equal(result.status, 0);
  const answer = JSON.parse(result.stdout).hookSpecificOutput;
  assert.equal(answer.permissionDecision, 'ask');
  assert.match(answer.permissionDecisionReason, /اختبار قبول/);
});

/** Runs on a new branch of the repository above, and hands over what a branch needs to do. */
function onBranch(name, body) {
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.t', ...args], { cwd: repo });
  git('switch', '--quiet', '--create', name);
  try {
    body({
      git,
      commit(files) {
        for (const [path, text] of Object.entries(files)) {
          mkdirSync(dirname(join(repo, path)), { recursive: true });
          writeFileSync(join(repo, path), text);
        }
        git('add', '.');
        git('commit', '--quiet', '-m', 'x');
      },
      edit(path) {
        const result = start('guard-edit.mjs', { cwd: repo, tool_input: { file_path: join(repo, path) } });
        return result.status === 2 ? 'refused' : result.stdout.includes('"ask"') ? 'asked' : 'free';
      },
    });
  } finally {
    git('switch', '--quiet', 'main');
  }
}

test('guard-edit leaves the acceptance test of this branch alone until it has merged', () =>
  onBranch('s-001-own', ({ git, commit, edit }) => {
    commit({ 'acceptance/own.test.ts': 'a test that this branch adds' });
    assert.equal(edit('acceptance/own.test.ts'), 'free');
    git('branch', '--quiet', '--force', 'main', 'HEAD');
    assert.equal(edit('acceptance/own.test.ts'), 'asked');
    git('branch', '--quiet', '--force', 'main', 'HEAD~1');
  }));

test('guard-edit knows a merged acceptance test by any name and however much it changed', () =>
  onBranch('s-002-moved', ({ git, commit, edit }) => {
    git('mv', 'acceptance/a.test.ts', 'acceptance/moved.test.ts');
    commit({});
    assert.equal(edit('acceptance/moved.test.ts'), 'asked');
    commit({ 'acceptance/moved.test.ts': 'nothing of the first text is left here' });
    assert.equal(edit('acceptance/moved.test.ts'), 'asked');
  }));

test('guard-edit asks about the part that was split off a merged test', () =>
  onBranch('s-006-split', ({ commit, edit }) => {
    commit({ 'acceptance/a.test.ts': 'the first half', 'acceptance/part.test.ts': 'the second half' });
    assert.equal(edit('acceptance/part.test.ts'), 'asked');
  }));

test('guard-edit looks at every common ancestor of the branch and main', () =>
  onBranch('s-007-slice', ({ git, commit, edit }) => {
    commit({ 'acceptance/slice.test.ts': 'the test of a slice' });
    git('switch', '--quiet', 'main');
    const first = git('rev-parse', 'HEAD').toString().trim();
    try {
      commit({ 'other.txt': 'main moves on' });
      git('switch', '--quiet', '--create', 's-008-stacked', 's-007-slice');
      git('merge', '--quiet', '--no-edit', 'main');
      git('mv', 'acceptance/slice.test.ts', 'acceptance/renamed.test.ts');
      git('commit', '--quiet', '-m', 'x');
      git('switch', '--quiet', 'main');
      git('merge', '--quiet', '--no-edit', 's-007-slice');
      git('switch', '--quiet', 's-008-stacked');
      assert.equal(git('merge-base', '--all', 'main', 'HEAD').toString().trim().split('\n').length, 2);
      assert.equal(edit('acceptance/renamed.test.ts'), 'asked');
    } finally {
      git('switch', '--quiet', 's-007-slice');
      git('branch', '--quiet', '--force', 'main', first);
    }
  }));

test('guard-edit knows a merged test that main has renamed since', () =>
  onBranch('s-003-old-name', ({ git, edit }) => {
    git('switch', '--quiet', 'main');
    git('mv', 'acceptance/a.test.ts', 'acceptance/b.test.ts');
    git('commit', '--quiet', '-m', 'x');
    git('switch', '--quiet', 's-003-old-name');
    try {
      assert.equal(edit('acceptance/a.test.ts'), 'asked');
    } finally {
      git('branch', '--quiet', '--force', 'main', 'HEAD');
    }
  }));

test('guard-edit asks about every committed acceptance test when there is no main to compare with', () =>
  onBranch('s-004-alone', ({ git, edit }) => {
    git('branch', '--quiet', '--move', 'main', 'elsewhere');
    try {
      assert.equal(edit('acceptance/a.test.ts'), 'asked');
      assert.equal(edit('acceptance/new.test.ts'), 'free');
    } finally {
      git('branch', '--quiet', '--move', 'elsewhere', 'main');
    }
  }));

test('guard-edit refuses a merged migration under a new name, not a draft that becomes one', () =>
  onBranch('s-005-migrations', ({ git, commit, edit }) => {
    git('mv', 'migrations/1.sql', 'migrations/one.sql');
    commit({ 'drafts/2.sql': 'create table seats (id bigint);' });
    git('mv', 'drafts/2.sql', 'migrations/2.sql');
    commit({});
    assert.equal(edit('migrations/one.sql'), 'refused');
    assert.equal(edit('migrations/2.sql'), 'free');
  }));

test('guard-edit is silent for a new file in a folder that does not exist yet', () => {
  const result = start('guard-edit.mjs', {
    cwd: repo,
    tool_input: { file_path: join(repo, 'apps', 'new', 'x.ts') },
  });
  assert.deepEqual([result.status, result.stdout, result.stderr], [0, '', '']);
});
