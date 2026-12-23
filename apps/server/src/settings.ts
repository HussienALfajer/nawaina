export function requiredSetting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. \`pnpm start\` sets it from .env.`);
  return value;
}
