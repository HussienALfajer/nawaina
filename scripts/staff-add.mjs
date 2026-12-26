// pnpm staff:add
// An account for somebody who works for Nawaina. Prints the link that opens it, once and for 24 hours.
import { serverCommand } from './server-command.mjs';

await serverCommand('staff-add');
