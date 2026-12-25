// The look of the applications comes from one source, packages/brand/src/look.ts. Works with nothing
// installed and without Docker: colours have nothing to do with the database.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { projectFiles } from './mobile.mjs';
import { root } from './run.mjs';

/** Writes the files that follow from the source. Without a folder: into the project. */
export async function writeLook(folder = '.') {
  const { files } = await import('../packages/brand/src/write.ts');
  for (const [path, content] of files()) {
    const target = resolve(root, folder, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Where the applications are not allowed to have a colour, a font size or a corner of their own. */
const PLACES = ['apps', 'packages/web', 'packages/mobile'];
const TESTS = /(^|\/)(acceptance|test|integration_test)\//;

/** Fails with everything that is wrong about the look, in words. */
export async function checkLook() {
  const { files } = await import('../packages/brand/src/write.ts');
  const { unreadablePairs, writtenByHand } = await import('../packages/brand/src/rules.ts');
  const generated = files();
  const committed = (path) =>
    existsSync(resolve(root, path)) ? readFileSync(resolve(root, path)) : undefined;
  const stale = [...generated].filter(([path, content]) => !committed(path)?.equals(content));
  const byHand = projectFiles(...PLACES)
    .filter((path) => !generated.has(path) && !TESTS.test(path))
    .filter((path) => /\.(css|html|tsx?|dart|xml|kt|java)$/.test(path))
    .flatMap((path) => writtenByHand(path, readFileSync(resolve(root, path), 'utf8')));
  const unreadable = unreadablePairs();

  const list = (lines) => lines.map((line) => `  ${line}\n`).join('');
  const problems = [
    stale.length > 0 &&
      `These files do not follow from packages/brand any more:\n${list(stale.map(([path]) => path))}Run \`pnpm generate --only look\`, read the difference, then commit it.`,
    unreadable.length > 0 &&
      `These cannot be read well enough. Change the colour in packages/brand/src/look.ts:\n${list(unreadable)}`,
    byHand.length > 0 &&
      `A colour, a font size or a corner is written by hand. Take it from packages/brand/src/look.ts (on the web \`var(--…)\`, in Flutter \`LookColours\`, \`LookType\` and \`LookCorner\`):\n${list(byHand)}`,
  ].filter(Boolean);
  if (problems.length > 0) throw new Error(problems.join('\n'));
}
