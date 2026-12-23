// PreToolUse (Bash|PowerShell): refuses commands whose effect cannot be undone or that go around
// the pull request. The rules are in policy.mjs. Any failure here refuses the call.
import { block, currentBranch, readEvent, run } from './io.mjs';
import { checkCommand } from './policy.mjs';

run(async () => {
  const event = await readEvent();
  const command = event.tool_input?.command;
  if (typeof command !== 'string') return;
  const reason = checkCommand(command, { branch: currentBranch(event.cwd) });
  if (reason) block(reason);
});
