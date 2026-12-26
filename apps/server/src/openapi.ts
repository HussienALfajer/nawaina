// Writes the contract to a file: `node dist/openapi.js openapi.json`. Needs no database.
import { writeFile } from 'node:fs/promises';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createApp } from './app.ts';

const [file] = process.argv.slice(2);
if (!file) throw new Error('Name the file to write the contract to');
process.env.DATABASE_URL ??= 'postgres://nobody@127.0.0.1/nothing';
process.env.SECRETS_KEY ??= 'only for the contract, which holds no secrets';
process.env.MAP_FOLDER ??= 'nowhere';
process.env.ROUTING_URL ??= 'http://127.0.0.1:9';
const app = await createApp();
const description = new DocumentBuilder().setTitle('Nawaina').setVersion('1').build();
const document = SwaggerModule.createDocument(app, description);
const contract = JSON.stringify(
  document,
  (key, value) => (isLimit(key, value) ? undefined : withNothing(value)),
  2,
);
await writeFile(file, `${contract}\n`);
await app.close();

/** Zod describes today's answer exactly. A client must accept fields that are added later (ADR-0005 point 2). */
function isLimit(key: string, value: unknown): boolean {
  return key === 'additionalProperties' && value === false;
}

/** In a list of words that may also be empty the contract has to name the empty one too, or clients forbid it. */
function withNothing(value: unknown): unknown {
  const { nullable, enum: words } = (value ?? {}) as { nullable?: boolean; enum?: unknown[] };
  return nullable && Array.isArray(words) && !words.includes(null)
    ? { ...(value as object), enum: [...words, null] }
    : value;
}
