// `node dist/captain-add.js`, for people `pnpm captain:add`: an invented captain, who enters the captain
// app with this number. Real ones come with their papers in M1.2, so a server that people use has no
// such command.
import { inDevelopment } from './environment.ts';
import { cleanNumber } from './phone/number.ts';
import { Mistake, run, words } from './staff/command.ts';

const WRONG = {
  short: 'is not complete',
  long: 'is longer than a number of its country',
  impossible: 'cannot be a phone number',
};

await run(async ({ database }) => {
  if (!inDevelopment()) throw new Mistake('Only a server in development has invented captains.');
  const { positionals, options } = words('pnpm captain:add <number> --name "<first name> <surname>"', 1, [
    'name',
  ]);
  const { is, number, shown } = cleanNumber(positionals[0] ?? '', 'SY');
  if (!number) throw new Mistake(`${positionals[0]} ${WRONG[is as keyof typeof WRONG]}.`);
  const [firstName = '', ...rest] = options.name.split(/\s+/);
  if (rest.length === 0) throw new Mistake(`"${options.name}" is one name. A captain has a surname too.`);
  const added = await database
    .insertInto('captains')
    .values({ number, first_name: firstName, last_name: rest.join(' ') })
    .onConflict((conflict) => conflict.column('number').doNothing())
    .returning('id')
    .executeTakeFirst();
  if (!added) throw new Mistake(`${shown} belongs to a captain already.`);
  console.log(
    `✓ ${options.name} may enter the captain app with ${shown}. The code appears where \`pnpm start\` runs.`,
  );
});
