// The settings of this computer, for the commands that use its database.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { root } from './run.mjs';

// What .env does not name, for example because it is older than the setting, comes from the example.
for (const file of ['.env', '.env.example']) {
  if (existsSync(resolve(root, file))) process.loadEnvFile(resolve(root, file));
}

export const setting = (name) => {
  const value = process.env[name];
  if (value) return value;
  console.error(`✗ ${name} is empty. Give it a value in .env, as .env.example does.`);
  process.exit(1);
};

export const databaseUrl = (role, password) =>
  `postgres://${role}:${encodeURIComponent(setting(password))}@127.0.0.1:${setting('POSTGRES_PORT')}/nawaina`;
