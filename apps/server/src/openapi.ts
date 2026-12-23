// Writes the contract to openapi.json: `node dist/openapi.js`. Needs no database.
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createApp } from './app.ts';

process.env.DATABASE_URL ??= 'postgres://nobody@127.0.0.1/nothing';
const app = await createApp();
const description = new DocumentBuilder().setTitle('Nawaina').setVersion('1').build();
const document = SwaggerModule.createDocument(app, description);
const contract = JSON.stringify(document, (key, value) => (isLimit(key, value) ? undefined : value), 2);
await writeFile(resolve(import.meta.dirname, '../openapi.json'), `${contract}\n`);
await app.close();

/** Zod describes today's answer exactly. A client must accept fields that are added later (ADR-0005 point 2). */
function isLimit(key: string, value: unknown): boolean {
  return key === 'additionalProperties' && value === false;
}
