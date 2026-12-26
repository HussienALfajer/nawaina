import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { startTestEnvironment, type TestEnvironment } from '@nawaina/test-environment';
import { openAccount, send, signIn } from '@nawaina/test-environment/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { RANGES } from '../src/settings/settings.ts';
import { base32, codeAt, matchingStep } from '../src/staff/changing-code.ts';

let nawaina: TestEnvironment;
beforeAll(async () => {
  nawaina = await startTestEnvironment();
});
afterAll(() => nawaina?.close());

test('changing codes are those of RFC 6238, and the secret is written as phones read it', () => {
  // Appendix B, the last six of its eight digits.
  const secret = Buffer.from('12345678901234567890');
  for (const [seconds, code] of [
    [59, '287082'],
    [1_111_111_109, '081804'],
    [20_000_000_000, '353130'],
  ] as const) {
    expect(codeAt(secret, Math.floor(seconds / 30))).toBe(code);
    expect(matchingStep(secret, code, seconds * 1000)).toBe(Math.floor(seconds / 30));
    expect(matchingStep(secret, code, (seconds + 60) * 1000)).toBeUndefined();
  }
  // RFC 4648, section 10.
  expect(base32(Buffer.from('fooba'))).toBe('MZXW6YTB');
});

test.each(['éééééé', '١٢٣٤٥٦', '😀😀😀', '12345\u0000'])(
  'a code that is no number, %j, does not tell that the password was right',
  async (code) => {
    const { email, password } = await openAccount(nawaina);
    const answer = async (typed: string) => {
      const refused = await signIn(nawaina, { email, password: typed, code });
      const { requestId: _, triesLeft, ...body } = (await refused.json()) as Record<string, unknown>;
      return { status: refused.status, triesLeft, body };
    };
    const wrong = await answer('wrong wrong wrong');
    expect(wrong).toMatchObject({ status: 401, triesLeft: 4 });
    expect(await answer(password)).toEqual({ ...wrong, triesLeft: 3 });
  },
);

test('the database accepts exactly the range that the message names', async () => {
  const save = (name: string, value: string) =>
    nawaina
      .query(`insert into setting_changes (name, value, made_by, reason) values ($1, $2, uuidv7(), 'test')`, [
        name,
        value,
      ])
      .then(
        () => true,
        (error: { constraint?: string }) => {
          expect(error.constraint).toMatch(/^setting_changes_/);
          return false;
        },
      );
  for (const [name, [least, most]] of Object.entries(RANGES)) {
    expect([await save(name, `${least}`), await save(name, `${most}`)], name).toEqual([true, true]);
    for (const wrong of [`${least - 1}`, `${most + 1}`, '4.5', '"4"', 'null']) {
      expect(await save(name, wrong), `${name} ${wrong}`).toBe(false);
    }
  }
});

test('every request under /v1/admin asks who sends it', async () => {
  const contract = JSON.parse(readFileSync(resolve(import.meta.dirname, '../openapi.json'), 'utf8')) as {
    paths: Record<string, Record<string, unknown>>;
  };
  const admin = Object.entries(contract.paths).filter(([path]) => path.startsWith('/v1/admin/'));
  expect(admin.length).toBeGreaterThan(0);
  for (const [path, methods] of admin) {
    for (const method of Object.keys(methods)) {
      const answer = await send(nawaina, method.toUpperCase(), path.slice('/v1/'.length));
      expect(answer.status, `${method} ${path}`).toBe(401);
    }
  }
});

test('a server that is not in development refuses the key that everybody can read', () => {
  const example = /^SECRETS_KEY=(.+)$/m.exec(
    readFileSync(resolve(import.meta.dirname, '../../../.env.example'), 'utf8'),
  )?.[1];
  const start = (key: string | undefined) =>
    spawnSync(
      process.execPath,
      [`${process.env.BUILD_FOLDER ?? '.'}/${process.env.BUILD_FOLDER ? 'server' : 'dist'}/main.js`],
      {
        cwd: resolve(import.meta.dirname, '..'),
        env: { ...process.env, ...nawaina.commandEnvironment, SERVER_PORT: '0', SECRETS_KEY: key },
        encoding: 'utf8',
        timeout: 20_000,
      },
    );
  for (const key of [example, 'short', '']) {
    const { status, stdout, stderr } = start(key);
    expect(status).not.toBe(0);
    expect(stdout + stderr).toContain('SECRETS_KEY');
  }
});
