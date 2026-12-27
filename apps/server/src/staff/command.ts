// What the commands for the staff share. They work on the server itself, with its rights and its key.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { Database } from '../database/database.ts';
import { isDatabaseUnavailable } from '../database/is-database-unavailable.ts';
import { requiredSetting } from '../environment.ts';
import { ProblemError } from '../http/problem.ts';
import { People } from './people.ts';
import { Secrets } from './secrets.ts';
import { Sessions } from './sessions.ts';
import { SignIn } from './sign-in.ts';

/** What the person who typed the command can repair. */
export class Mistake extends Error {}

type Tools = { database: Database; secrets: Secrets; people: People; signIn: SignIn };

/** Runs one command. Every way to fail ends with one line and with 1. */
export async function run(command: (tools: Tools) => Promise<void>): Promise<void> {
  let database: Database | undefined;
  try {
    const secrets = new Secrets();
    database = new Database();
    const sessions = new Sessions(database, secrets);
    const people = new People(database, secrets, sessions);
    await command({ database, secrets, people, signIn: new SignIn(database, secrets, sessions) });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const own = error instanceof Mistake || error instanceof ProblemError;
    console.error(
      isDatabaseUnavailable(error)
        ? '✗ The database does not answer, so nothing was done. Is `pnpm start` running?'
        : own
          ? `✗ ${reason}`
          : `✗ Nothing was done: ${reason}. After an update, \`pnpm start\` brings the database up to date.`,
    );
    process.exitCode = 1;
  } finally {
    await database?.destroy();
  }
}

/** The words after the command: `count` of them, and options that each take a value. `optional` may be left out. */
export function words<Option extends string, Optional extends string = never>(
  usage: string,
  count: number,
  options: readonly Option[],
  optional: readonly Optional[] = [],
) {
  try {
    const { values, positionals } = parseArgs({
      // A number below zero is a value that somebody typed, and not an option.
      args: process.argv.slice(2).map((word) => word.replace(/^-(?=\d)/, '\u2212')),
      allowPositionals: true,
      options: Object.fromEntries(
        [...options, ...optional].map((name) => [name, { type: 'string' as const }]),
      ),
    });
    const given: Record<string, string> = Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, String(value).trim()]),
    );
    if (positionals.length === count && [...options, ...Object.keys(given)].every((name) => given[name])) {
      return { positionals, options: given as Record<Option, string> & Partial<Record<Optional, string>> };
    }
  } catch {
    // An option that does not exist. The usage says which ones do.
  }
  throw new Mistake(`It goes like this: ${usage}`);
}

export const printLink = (token: string): void => {
  // After the # nothing is sent to a server or written into its log.
  const address = new URL('/open', requiredSetting('ADMIN_URL'));
  console.log(`  This link works once and for 24 hours. Give it to nobody but this person:

  ${address}#${token}
`);
};

/** Asks one question after the other. Also reads answers that another program sends. */
export async function ask(questions: { question: string; hidden?: boolean }[]): Promise<string[]> {
  let quiet = false;
  const shown = new Writable({
    write: (chunk, _, done) => {
      if (!quiet) process.stderr.write(chunk);
      done();
    },
  });
  const terminal = Boolean(process.stdin.isTTY);
  const lines = createInterface({ input: process.stdin, output: shown, terminal });
  // Ctrl+C in raw mode comes here and not to the program.
  lines.on('SIGINT', () => process.exit(130));
  const reader = lines[Symbol.asyncIterator]();
  try {
    const answers: string[] = [];
    for (const { question, hidden = false } of questions) {
      process.stderr.write(`${question}: `);
      quiet = hidden;
      const { value, done } = await reader.next();
      quiet = false;
      if (hidden || !terminal) process.stderr.write('\n');
      if (done || !value) throw new Mistake('Without an answer nothing is changed.');
      answers.push(value);
    }
    return answers;
  } finally {
    lines.close();
  }
}
