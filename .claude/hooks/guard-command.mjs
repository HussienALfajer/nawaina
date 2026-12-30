// PreToolUse (Bash|PowerShell): refuses commands whose effect cannot be undone or that go around
// the pull request (policy.mjs), and commands that wait long in front of the session (waits.mjs). Any
// failure here refuses the call.
import { block, currentBranch, readEvent, run } from './io.mjs';
import { checkCommand } from './policy.mjs';
import { checkWait } from './waits.mjs';

run(async () => {
  const event = await readEvent();
  const command = event.tool_input?.command;
  if (typeof command !== 'string') return;
  const reason = checkCommand(command, { branch: currentBranch(event.cwd) }) ?? checkWait(event.tool_input);
  if (reason) block(reason);
});
