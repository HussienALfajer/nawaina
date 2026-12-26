// pnpm ledger:check
// Recomputes every balance of the ledger and says whether all of them are right (MON-14). Looks at the
// database of `pnpm start`, or at the one that DATABASE_URL names. Changes nothing.
import { serverCommand } from './server-command.mjs';

await serverCommand('ledger-check');
