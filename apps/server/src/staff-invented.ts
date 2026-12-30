// `node dist/staff-invented.js`, for people `pnpm staff:invented`: how to enter the panel on a computer
// for development. `pnpm start` runs it too. Everybody can read the password here, so a server that is
// not in development neither makes this person nor lets them in.
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { sql } from 'kysely';
import { inDevelopment, requiredSetting } from './environment.ts';
import { changeSetting, settingAt } from './settings/settings.ts';
import { codeAt, stepOf } from './staff/changing-code.ts';
import { Mistake, run } from './staff/command.ts';
import { hashPassword } from './staff/password.ts';

const EMAIL = 'owner@example.com';
const PASSWORD = 'nawaina-on-this-computer';
const SECRET = createHash('sha1').update('the phone of the invented owner').digest();

await run(async ({ database, secrets }) => {
  if (!inDevelopment()) throw new Mistake('Only a server in development has an invented owner.');
  const passwordHash = await hashPassword(PASSWORD);
  const step = await database.transaction().execute(async (db) => {
    await db
      .insertInto('staff')
      .values({ email: EMAIL, name: 'سليم', role: 'owner', invented: true })
      .onConflict((conflict) => conflict.expression(sql`lower(email)`).doNothing())
      .execute();
    const person = await db
      .selectFrom('staff')
      .select(['id', 'totp_last_step', 'invented'])
      .where('email', '=', EMAIL)
      .forNoKeyUpdate()
      .executeTakeFirstOrThrow();
    if (!person.invented) throw new Mistake(`${EMAIL} is not the invented owner in this database.`);
    // Every time, because somebody may have tried `pnpm staff:reset` on it or changed SECRETS_KEY.
    await db
      .updateTable('staff')
      .set({ password_hash: passwordHash, totp_secret: secrets.encrypt(SECRET, person.id) })
      .where('id', '=', person.id)
      .execute();
    // The button of emergencies shows itself only with a number (AC-12 of S-023). This one reaches nobody.
    if ((await settingAt(db, 'policePhone')) === null)
      await changeSetting(db, {
        name: 'policePhone',
        value: '+963000000112',
        madeBy: person.id,
        reason: 'مثال',
      });
    return Number(person.totp_last_step);
  });
  // A code works once. The server takes the next one half a minute early, and none before that.
  while (step > stepOf(Date.now())) await sleep(500);
  const code = codeAt(SECRET, Math.max(stepOf(Date.now()), step + 1));
  console.log(`  Admin panel, with an invented owner: ${requiredSetting('ADMIN_URL')}
    E-mail:   ${EMAIL}
    Password: ${PASSWORD}
    Code:     ${code}, for about half a minute. \`pnpm staff:invented\` prints the next one.`);
});
