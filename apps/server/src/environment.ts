export function requiredSetting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. \`pnpm start\` sets it from .env.`);
  return value;
}

/** Set by `pnpm start` alone. Only then the invented owner may enter and the example key is enough. */
export const inDevelopment = (): boolean => process.env.NAWAINA_DEVELOPMENT === 'true';
