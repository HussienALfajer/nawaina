// S-008, AC-8 and AC-10: what must not be found, and whom only development knows.
import { startTestEnvironment } from '@nawaina/test-environment';
import {
  addStaff,
  atTheStartOfACode,
  changingCode,
  command,
  cookieOf,
  openAccount,
  PASSWORD,
  send,
  signIn,
} from '@nawaina/test-environment/staff';
import { expect, test } from 'vitest';

test('AC-8 no password, code, secret or token is in the log of the server or readable in the database', async () => {
  const nawaina = await startTestEnvironment();
  try {
    await atTheStartOfACode(20_000);
    const owner = await openAccount(nawaina);
    const waiting = await addStaff(nawaina, 'support');
    const opened = await send(nawaina, 'POST', 'staff/links/open', { body: { token: waiting.token } });
    const code = changingCode(owner.secret);
    const entered = await signIn(nawaina, { ...owner, code });
    await signIn(nawaina, { ...owner, password: 'a wrong password 77', code: '918273' });
    // What a careless client might do.
    await send(nawaina, 'GET', `staff/links/open?token=${waiting.token}`);
    await command(
      nawaina,
      'setting',
      ['staffTries', '6', '--reason', 'تجربة'],
      `${owner.email}\n${PASSWORD}\n${changingCode(owner.secret, 1)}\n`,
    );
    await nawaina.stopDatabase();
    await signIn(nawaina, { ...owner, code });
    await nawaina.startDatabase();

    const secrets = {
      password: PASSWORD,
      'wrong password': 'a wrong password 77',
      'secret of the phone': owner.secret,
      'secret behind an unused link': ((await opened.json()) as { secret: string }).secret,
      'token of a link': owner.token,
      'token of an unused link': waiting.token,
      'token of a session': cookieOf(entered).split('=')[1] as string,
      'paper code': owner.paperCodes[0] as string,
    };
    const tables = await nawaina.query<{ name: string }>(
      `select table_name as name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`,
    );
    const contents = await Promise.all(
      tables.map(async ({ name }) => JSON.stringify(await nawaina.query(`select t::text from "${name}" t`))),
    );
    // Bytes appear in hexadecimal there.
    const forms = (text: string) => [
      text,
      Buffer.from(text).toString('hex'),
      Buffer.from(text).toString('base64'),
    ];
    for (const [what, secret] of Object.entries(secrets)) {
      expect(secret.length, what).toBeGreaterThan(5);
      for (const form of forms(secret)) {
        expect(nawaina.serverOutput().includes(form), `${what} in the log`).toBe(false);
        expect(contents.join().includes(form), `${what} in the database`).toBe(false);
      }
    }
    // Six digits may be part of another number, so the changing code is looked for as a word.
    expect(nawaina.serverOutput()).not.toMatch(new RegExp(`\\b(${code}|918273)\\b`));
    expect(nawaina.serverOutput()).not.toContain(owner.email);
  } finally {
    await nawaina.close();
  }
});

test('AC-10 the invented owner enters only while the server is in development', async () => {
  const nawaina = await startTestEnvironment({ development: true });
  try {
    const made = await command(nawaina, 'staff:invented', []);
    expect(made.code, made.output).toBe(0);
    const [email = ''] = made.output.match(/\S+@example\.com/) ?? [];
    const password = /Password:\s+(.+)/.exec(made.output)?.[1]?.trim() ?? '';
    // The command prints the code of this moment, because no phone knows this person.
    const code = async () =>
      /\b\d{6}\b/.exec((await command(nawaina, 'staff:invented', [])).output)?.[0] ?? '';
    await atTheStartOfACode();
    const entered = await signIn(nawaina, { email, password, code: await code() });
    expect(entered.status).toBe(201);

    // The same database behind a server that people use.
    await nawaina.stopServer();
    await nawaina.startServer({ development: false });
    await atTheStartOfACode();
    const cookie = cookieOf(entered);
    expect((await send(nawaina, 'GET', 'staff/sessions/current', { cookie })).status).toBe(401);
    await new Promise((done) => setTimeout(done, 30_000 - (Date.now() % 30_000)));
    const refused = await signIn(nawaina, { email, password, code: await code() });
    expect(await refused.json()).toMatchObject({ code: 'code_wrong' });
  } finally {
    await nawaina.close();
  }
}, 120_000);

test('AC-10 a command for a server that is not in development makes no such person', async () => {
  const nawaina = await startTestEnvironment();
  try {
    const { code } = await command(nawaina, 'staff:invented', []);
    expect(code).toBe(1);
    expect(await nawaina.query('select from staff')).toEqual([]);
  } finally {
    await nawaina.close();
  }
});
