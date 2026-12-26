// Read by `pnpm typecheck`, never run: a name that no file in packages/brand/icons has does not pass.
import { Icon } from '../src/index.ts';

export const known = <Icon name="mosque" />;
// @ts-expect-error -- when this name is accepted, this line fails the check (AC-7)
export const unknown = <Icon name="mosk" />;
