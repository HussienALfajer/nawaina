// `node dist/setting.js`, for people `pnpm setting`: changes a setting that has no field on a page, in
// the name of an owner (AC-7 of S-008).
import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { changeSetting, RANGES, type Settings, settingAt } from './settings/settings.ts';
import { writeLog } from './staff/audit-log.ts';
import { ask, Mistake, run, words } from './staff/command.ts';
import { may } from './staff/roles.ts';

const isSetting = (name: string): name is keyof Settings => Object.hasOwn(RANGES, name);

await run(async ({ signIn }) => {
  const { positionals, options } = words('pnpm setting <name> <value> --reason "<why>"', 2, ['reason']);
  const [name = '', typed = ''] = positionals;
  if (!isSetting(name)) {
    throw new Mistake(`There is no setting "${name}". There are: ${Object.keys(RANGES).join(', ')}.`);
  }
  const [least, most] = RANGES[name];
  const value = /^\d{1,15}$/.test(typed) ? Number(typed) : Number.NaN;
  if (!(value >= least && value <= most)) {
    throw new Mistake(`${name} is a whole number from ${least} to ${most}. "${typed}" is not.`);
  }

  console.error('Only an owner may change a setting. The log will name them.');
  const [email = '', password = '', code = ''] = await ask([
    { question: 'E-mail' },
    { question: 'Password', hidden: true },
    { question: 'Code from the phone' },
  ]);
  const { old } = await signIn.prove({ email, password, code }, randomUUID(), async (db, person) => {
    const by = { staffId: person.id, channel: 'command' } as const;
    if (!may(person.role, 'changeSettings')) {
      await writeLog(db, { action: 'refused', permission: 'changeSettings', ...by });
      return { old: undefined };
    }
    // One change of a setting after the other, so that the log has the value that was really there.
    await sql`select pg_advisory_xact_lock(hashtext(${`setting ${name}`}))`.execute(db);
    const before = await settingAt(db, name);
    await changeSetting(db, { name, value, madeBy: person.id, reason: options.reason });
    await writeLog(db, {
      action: 'setting_changed',
      setting: name,
      old: before,
      new: value,
      reason: options.reason,
      ...by,
    });
    return { old: before };
  });
  if (old === undefined) throw new Mistake('This account may not change settings. Nothing was changed.');
  console.log(`✓ ${name} was ${old} and is ${value} now.`);
});
