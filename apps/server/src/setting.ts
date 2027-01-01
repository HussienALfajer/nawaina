// `node dist/setting.js`, for people `pnpm setting`: changes a setting that has no field on a page, in
// the name of an owner (AC-7 of S-008).
import { randomUUID } from 'node:crypto';
import { Words } from './rides/shapes.ts';
import {
  FALLING,
  LINES,
  lockSetting,
  type Numbers,
  RANGES,
  SWITCHES,
  saveSetting,
  settingAt,
} from './settings/settings.ts';
import { writeLog } from './staff/audit-log.ts';
import { ask, Mistake, run, words } from './staff/command.ts';
import { may } from './staff/roles.ts';

const isNumber = (name: string): name is keyof Numbers => Object.hasOwn(RANGES, name);
const isSwitch = (name: string): name is (typeof SWITCHES)[number] =>
  (SWITCHES as readonly string[]).includes(name);
const isLine = (name: string): name is keyof typeof LINES => Object.hasOwn(LINES, name);

const isFalling = (name: string): name is keyof typeof FALLING => Object.hasOwn(FALLING, name);

type Changeable = keyof Numbers | keyof typeof FALLING | keyof typeof LINES | (typeof SWITCHES)[number];
/** The value that somebody typed. `none` takes a line of words away. */
function readValue(name: Changeable, typed: string): number | string | boolean | number[] | null {
  if (isSwitch(name)) {
    if (typed === 'on' || typed === 'off') return typed === 'on';
    throw new Mistake(`${name} is \`on\` or \`off\`.`);
  }
  if (isLine(name)) {
    if (typed === 'none') return null;
    const line = Words(LINES[name]).safeParse(typed);
    if (line.success) return line.data;
    throw new Mistake(`${name} is one line of at most ${LINES[name]} letters, or \`none\`.`);
  }
  if (isFalling(name)) {
    const [least, most] = FALLING[name];
    const days = /^\d{1,3}(,\d{1,3}){2}$/.test(typed) ? typed.split(',').map(Number) : [];
    const isGood = days.every((day, at) => day >= least && day <= most && day < (days[at - 1] ?? most + 1));
    if (days.length === 3 && isGood) return days;
    throw new Mistake(`${name} is three falling numbers from ${most} to ${least}, such as 30,7,1.`);
  }
  const [least, most] = RANGES[name];
  const value = /^\d{1,15}$/.test(typed) ? Number(typed) : Number.NaN;
  if (value >= least && value <= most) return value;
  throw new Mistake(`${name} is a whole number from ${least} to ${most}. "${typed}" is not.`);
}

const say = (value: unknown) => (typeof value === 'boolean' ? (value ? 'on' : 'off') : (value ?? 'none'));

await run(async ({ signIn }) => {
  const { positionals, options } = words('pnpm setting <name> <value> --reason "<why>"', 2, ['reason']);
  const [name = '', typed = ''] = positionals;
  if (!isNumber(name) && !isLine(name) && !isSwitch(name) && !isFalling(name)) {
    const all = [...Object.keys(RANGES), ...Object.keys(LINES), ...SWITCHES, ...Object.keys(FALLING)].join(
      ', ',
    );
    throw new Mistake(`There is no setting "${name}". There are: ${all}.`);
  }
  const value = readValue(name, typed);

  console.error('Only an owner may change a setting. The log will name them.');
  const [email = '', password = '', code = ''] = await ask([
    { question: 'E-mail' },
    { question: 'Password', hidden: true },
    { question: 'Code from the phone' },
  ]);
  const { old, startsAt, isSame } = await signIn.prove(
    { email, password, code },
    randomUUID(),
    async (db, person) => {
      const by = { staffId: person.id, channel: 'command' } as const;
      if (!(await may(db, person.role, 'changeSettings'))) {
        await writeLog(db, { action: 'refused', permission: 'changeSettings', ...by });
        return { old: undefined, startsAt: null, isSame: false };
      }
      await lockSetting(db, name);
      const before = await settingAt(db, name);
      const change = { name, value: value as never, madeBy: person.id, reason: options.reason };
      const saved = await saveSetting(db, change);
      if (!saved) return { old: before, startsAt: null, isSame: true };
      await writeLog(db, {
        action: 'setting_changed',
        setting: name,
        old: before,
        new: value,
        reason: options.reason,
        ...by,
      });
      return { old: before, startsAt: saved.startsAt, isSame: false };
    },
  );
  if (old === undefined) throw new Mistake('This account may not change settings. Nothing was changed.');
  if (isSame) return console.log(`✓ ${name} is ${say(value)} already, or will be. Nothing was changed.`);
  const since = startsAt?.toLocaleString('en-GB', { timeZone: 'Asia/Damascus' });
  // INV-8: what makes a ride dearer is announced before it counts.
  if (since) console.log(`✓ ${name} is ${say(old)} and will be ${say(value)} from ${since} in Syria on.`);
  else console.log(`✓ ${name} was ${say(old)} and is ${say(value)} now.`);
});
