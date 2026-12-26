import { logo } from './look/shapes.generated.ts';
import { Text, textOf } from './Text.tsx';

/** The whole of an application whose first page is not built yet. */
export const Soon = () => (
  <main className="soon">
    <svg viewBox={`0 0 ${logo.width} ${logo.height}`} role="img" aria-label={textOf('brand')}>
      <path d={logo.path} fillRule="evenodd" />
    </svg>
    <p>
      <Text id="soon" />
    </p>
  </main>
);
