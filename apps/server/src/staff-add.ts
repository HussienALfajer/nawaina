// `node dist/staff-add.js`, for people `pnpm staff:add`: an account for somebody who works for Nawaina,
// and the link that opens it.
import { z } from 'zod';
import { Mistake, printLink, run, words } from './staff/command.ts';
import { Role } from './staff/roles.ts';

await run(async ({ people }) => {
  const usage = `pnpm staff:add <e-mail> --name "<name>" --role ${Role.options.join('|')}`;
  const { positionals, options } = words(usage, 1, ['name', 'role']);
  const email = z.email().safeParse(positionals[0]);
  if (!email.success) throw new Mistake(`"${positionals[0]}" is not an e-mail.`);
  const role = Role.safeParse(options.role);
  if (!role.success) throw new Mistake(`There is no role "${options.role}". ${usage}`);
  const token = await people.add({ email: email.data, name: options.name, role: role.data });
  if (!token) {
    throw new Mistake(`${email.data} has an account already. \`pnpm staff:reset\` makes a new link for it.`);
  }
  console.log(`✓ ${options.name} may open an account with the role ${role.data}.`);
  printLink(token);
});
