// `node dist/captain-add.js`, for people `pnpm captain:add`: an invented captain, who enters the captain
// app with this number. Real ones come with their papers in M1.2, so a server that people use has no
// such command.
import { inDevelopment } from './environment.ts';
import { cleanNumber } from './phone/number.ts';
import { VEHICLE_TYPES } from './prices/price.ts';
import { addCaptain } from './rides/invented.ts';
import { Mistake, run, words } from './staff/command.ts';

const WRONG = {
  short: 'is not complete',
  long: 'is longer than a number of its country',
  impossible: 'cannot be a phone number',
};

await run(async ({ database }) => {
  if (!inDevelopment()) throw new Mistake('Only a server in development has invented captains.');
  const { positionals, options } = words(
    'pnpm captain:add <number> --name "<first name> <surname>" [--type taxi|private] [--model <car>] [--colour <colour>] [--plate <plate>]',
    1,
    ['name'],
    ['type', 'model', 'colour', 'plate'],
  );
  const { is, number, shown } = cleanNumber(positionals[0] ?? '', 'SY');
  if (!number) throw new Mistake(`${positionals[0]} ${WRONG[is as keyof typeof WRONG]}.`);
  const [firstName = '', ...rest] = options.name.split(/\s+/);
  if (rest.length === 0) throw new Mistake(`"${options.name}" is one name. A captain has a surname too.`);
  const type = VEHICLE_TYPES.find((name) => name === (options.type ?? 'taxi'));
  if (!type)
    throw new Mistake(`${options.type} is no type of vehicle. There are ${VEHICLE_TYPES.join(' and ')}.`);
  const car = { model: options.model, colour: options.colour, plate: options.plate };
  const added = await addCaptain(database, { number, firstName, lastName: rest.join(' '), type, ...car });
  if (!added) throw new Mistake(`${shown} belongs to a captain already.`);
  console.log(
    `✓ ${options.name} may enter the captain app with ${shown}. The code appears where \`pnpm start\` runs.`,
  );
});
