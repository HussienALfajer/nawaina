// pnpm setting
// Changes a setting that has no field on a page. Asks for e-mail, password and code of an owner.
import { serverCommand } from './server-command.mjs';

await serverCommand('setting');
