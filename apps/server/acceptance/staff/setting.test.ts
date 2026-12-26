// S-008, AC-7: `pnpm setting`, for the settings that have no field on a page.
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import {
  atTheStartOfACode,
  changingCode,
  command,
  openAccount,
  type Staff,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';

let nawaina: TestEnvironment;
let owner: Staff;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
  owner = await openAccount(nawaina);
});
/** Somebody whose code of this moment nobody has used. */
const newOwner = async () => {
  await atTheStartOfACode();
  owner = await openAccount(nawaina);
};
afterAll(() => nawaina?.close());

const answers = ({ email, password, secret }: Staff, code = changingCode(secret)) =>
  `${email}\n${password}\n${code}\n`;
const change = (args: string[], input: string) =>
  command(nawaina, 'setting', [...args, '--reason', 'تجربة'], input);
const settingNow = async (name: string) =>
  (await nawaina.query<{ value: unknown }>('select setting_at($1) as value', [name]))[0]?.value;

test('the sign-in of staff starts with 5 tries, 15 minutes and 12 hours', async () => {
  const names = ['staffTries', 'staffWaitMinutes', 'staffIdleHours'];
  expect(await Promise.all(names.map(settingNow))).toEqual([5, 15, 12]);
});

test('AC-7 an owner changes a setting, it works at once, and the log names the person with both values', async () => {
  await newOwner();
  const { code, output } = await change(['staffTries', '4'], answers(owner));
  expect(code, output).toBe(0);
  try {
    expect(await settingNow('staffTries')).toBe(4);
    const wrong = await signIn(nawaina, { email: 'nobody@example.com', password: 'x', code: '000000' });
    expect(await wrong.json()).toMatchObject({ triesLeft: 3 });
    const log = await send(nawaina, 'GET', 'admin/log?kind=settings', { cookie: owner.cookie });
    expect(((await log.json()) as { lines: unknown[] }).lines[0]).toMatchObject({
      who: { id: owner.id, name: owner.name },
      channel: 'command',
      action: 'setting_changed',
      setting: 'staffTries',
      old: 5,
      new: 4,
      reason: 'تجربة',
    });
  } finally {
    const other = await openAccount(nawaina);
    expect((await change(['staffTries', '5'], answers(other))).code).toBe(0);
  }
});

test('AC-7 nothing changes without the right data of an owner', async () => {
  await newOwner();
  const support = await openAccount(nawaina, 'support');
  const lines = () =>
    nawaina.query(`select action from audit_log where staff_id = $1 and action = 'refused'`, [support.id]);
  for (const [who, input] of [
    ['wrong code', answers(owner, changingCode(owner.secret, 100))],
    ['wrong password', answers({ ...owner, password: 'wrong wrong wrong' })],
    ['nobody', answers({ ...owner, email: 'nobody@example.com' })],
    ['support', answers(support)],
    ['no answer', ''],
  ] as const) {
    const { code, output } = await change(['staffIdleHours', '10'], input);
    expect(code, who).toBe(1);
    expect(output, who).not.toMatch(/^\s+at /m);
  }
  expect(await settingNow('staffIdleHours')).toBe(12);
  expect(await lines()).toHaveLength(1);
});

test('AC-7 the wrong tries of the command and of the panel are counted together', async () => {
  await newOwner();
  for (let at = 0; at < 5; at += 1) {
    await signIn(nawaina, { ...owner, code: changingCode(owner.secret, 100) });
  }
  expect((await change(['staffIdleHours', '10'], answers(owner))).code).toBe(1);
  expect(await settingNow('staffIdleHours')).toBe(12);
});

test.each([
  ['staffTries', '0'],
  ['staffTries', '1000'],
  ['staffTries', '4.5'],
  ['staffTries', 'five'],
  ['staffWaitMinutes', '0'],
  ['staffIdleHours', '-1'],
  ['staffIdleHours', '100000'],
  ['noSuchSetting', '1'],
])('AC-7 %s = %s is refused, and the message says what is allowed', async (name, value) => {
  // With the right data of somebody who does not wait, so that only the value can be the reason.
  await newOwner();
  const before = await nawaina.query('select count(*)::int from setting_changes');
  const { code, output } = await change([name, value], answers(owner));
  expect(code).toBe(1);
  expect(output).not.toMatch(/^\s+at /m);
  expect(output).toMatch(name === 'noSuchSetting' ? /staffTries/ : /\d+ to \d+/);
  expect(await nawaina.query('select count(*)::int from setting_changes')).toEqual(before);
});
