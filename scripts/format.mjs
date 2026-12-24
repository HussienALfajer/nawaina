// pnpm format
// Repairs the format of everything, the mobile apps too when Flutter is installed.
import { dart, flutterIsInstalled, projectFiles } from './mobile.mjs';
import { node, programPath } from './run.mjs';

const problems = [];
const run = (work) => work.then(process.stdout.write.bind(process.stdout), (error) => problems.push(error));
await run(node([programPath('biome'), 'check', '--write']));
if (flutterIsInstalled()) {
  await run(dart(['format', ...projectFiles('*.dart').filter((file) => !/\/(generated|l10n)\//.test(file))]));
}
for (const { message } of problems) console.error(message);
process.exitCode = problems.length > 0 ? 1 : 0;
