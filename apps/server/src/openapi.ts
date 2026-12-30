// Writes the contract to a file: `node dist/openapi.js openapi.json`. Needs no database.
import { writeFile } from 'node:fs/promises';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createApp } from './app.ts';

const [file] = process.argv.slice(2);
if (!file) throw new Error('Name the file to write the contract to');
process.env.DATABASE_URL ??= 'postgres://nobody@127.0.0.1/nothing';
process.env.SECRETS_KEY ??= 'only for the contract, which holds no secrets';
process.env.ADMIN_URL ??= 'http://127.0.0.1:9';
process.env.CUSTOMER_WEB_URL ??= 'http://127.0.0.1:9';
process.env.SIGN_IN_CODES ??= 'off';
process.env.MAP_FOLDER ??= 'nowhere';
process.env.ROUTING_URL ??= 'http://127.0.0.1:9';
const app = await createApp();
const description = new DocumentBuilder().setTitle('Nawaina').setVersion('1').addBearerAuth().build();
const document = SwaggerModule.createDocument(app, description);
const contract = JSON.stringify(
  document,
  (key, value) => (isLimit(key, value) ? undefined : withType(withNothing(value))),
  2,
);
await writeFile(file, `${contract}\n`);
await app.close();

/** Zod describes today's answer exactly. A client must accept fields that are added later (ADR-0005 point 2). */
function isLimit(key: string, value: unknown): boolean {
  return key === 'additionalProperties' && value === false;
}

/**
 * `nullable` means something only beside a type (OpenAPI 3.0.3). Without it the client of the mobile apps
 * expects a value that may be null, and fails on it.
 */
function withType(value: unknown): unknown {
  const mayBeNull = typeof value === 'object' && value !== null && 'nullable' in value && 'allOf' in value;
  return mayBeNull && !('type' in value) ? { type: 'object', ...value } : value;
}

/** In a list of words that may also be empty the contract has to name the empty one too, or clients forbid it. */
function withNothing(value: unknown): unknown {
  const { nullable, enum: words } = (value ?? {}) as { nullable?: boolean; enum?: unknown[] };
  return nullable && Array.isArray(words) && !words.includes(null)
    ? { ...(value as object), enum: [...words, null] }
    : value;
}
