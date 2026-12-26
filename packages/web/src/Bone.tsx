import { Fragment, type ReactNode } from 'react';
import { textOf } from './Text.tsx';

/** A grey shape in the line of a word that is not there yet, so that the line is as high as it will be. */
export const Bone = ({ share }: { share: number }) => (
  <span className="bone" style={{ inlineSize: `${share}%` }} />
);

/** The places of what is loading, several times the same one. A screen reader hears one word. */
export const Bones = ({
  className,
  count,
  children,
}: {
  className: string;
  count: number;
  children: ReactNode;
}) => (
  <div className={className} role="img" aria-label={textOf('loading')}>
    {Array.from({ length: count }, (_, at) => (
      <Fragment key={at}>{children}</Fragment>
    ))}
  </div>
);
