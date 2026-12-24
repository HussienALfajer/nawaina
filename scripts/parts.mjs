// How `pnpm check` and `pnpm check:phone` run their parts and say how each of them ended.

export const failedParts = [];

const withoutColours = (text) =>
  text.replaceAll(new RegExp(`${String.fromCharCode(27)}\\[[\\d;]*m`, 'g'), '');

/** Runs one part and prints its result. Never throws: the other parts go on. */
export async function part(name, work) {
  const started = Date.now();
  const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
  try {
    const output = [await work()].flat().join('\n');
    const summary = /^\s*(✓ \d+ documents.*|Tests +\d.*|\d+ passed.*|ℹ pass \d+)/m.exec(
      withoutColours(output),
    )?.[1];
    console.log(`✓ ${name} (${seconds()})${summary ? `: ${summary.trim()}` : ''}`);
    return true;
  } catch (error) {
    failedParts.push(name);
    console.error(`✗ ${name} (${seconds()})\n${error.message}\n`);
    return false;
  }
}
