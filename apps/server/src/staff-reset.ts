// `node dist/staff-reset.js`, for people `pnpm staff:reset`: for somebody who lost the password or the
// phone. Everything old ends at once, and a new link opens the account again.
import { Mistake, printLink, run, words } from './staff/command.ts';

await run(async ({ people }) => {
  const { positionals } = words('pnpm staff:reset <e-mail>', 1, []);
  const [email = ''] = positionals;
  const reset = await people.reset(email);
  if (!reset) throw new Mistake(`${email} has no account.`);
  console.log(`✓ ${reset.name} is signed out everywhere. The old password, phone and paper codes are gone.`);
  printLink(reset.token);
});
