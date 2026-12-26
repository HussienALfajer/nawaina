// pnpm staff:reset
// For somebody who lost the password or the phone: ends everything old and prints a new link.
import { serverCommand } from './server-command.mjs';

await serverCommand('staff-reset');
