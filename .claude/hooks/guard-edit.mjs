// PreToolUse (Edit|Write|NotebookEdit): refuses edits to merged migrations and asks the owner
// before an acceptance test that is already merged changes. The rules are in policy.mjs. Files that never
// change are protected by deny rules in settings.json instead. Any failure here refuses the call.
import { dirname, relative, resolve } from 'node:path';

import { block, existsIn, movedSince, readEvent, repoRoot, run } from './io.mjs';
import { checkEdit } from './policy.mjs';

run(async () => {
  const event = await readEvent();
  const target = event.tool_input?.file_path ?? event.tool_input?.notebook_path;
  if (typeof target !== 'string') return;
  const file = resolve(event.cwd ?? '.', target);
  const root = repoRoot(dirname(file));
  if (!root) return;
  const path = relative(root, file).replaceAll('\\', '/');
  if (path.startsWith('..')) return;
  const verdict = checkEdit(path, {
    // A file that was only renamed is still the merged one.
    inMain: ['main', 'origin/main'].some((ref) => existsIn(ref, path, root) || movedSince(ref, path, root)),
  });
  if (!verdict) return;
  if (verdict.decision === 'deny') block(verdict.reason);
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: verdict.reason,
      },
    }),
  );
});
