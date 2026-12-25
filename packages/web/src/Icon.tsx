import { icons } from './look/shapes.generated.ts';

/** An icon in the colour of the text around it. It never stands without its word, so nobody reads it out. */
export const Icon = ({ name }: { name: keyof typeof icons }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
);
