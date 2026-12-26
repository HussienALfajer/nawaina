import { type ReactNode, useId } from 'react';
import { PassengerMark } from './Icon.tsx';
import { symbol, wave } from './look/shapes.generated.ts';
import { whileSeen } from './while-seen.ts';

/**
 * Loading (D-023): the noon fills with yellow up to the head and empties again. Small it stands in a
 * dark circle, large it has an outline.
 */
export function Noon({ large = false }: { large?: boolean }) {
  const shape = useId();
  return (
    <svg
      ref={whileSeen}
      className={large ? 'noon large' : 'noon'}
      viewBox={`0 0 ${symbol.width} ${symbol.height}`}
      aria-hidden="true"
    >
      <clipPath id={shape}>
        <path d={symbol.path} clipRule="evenodd" />
      </clipPath>
      <g clipPath={`url(#${shape})`}>
        <rect width={symbol.width} height={symbol.height} />
        <g className="level">
          <path className="wave" d={wave} />
        </g>
        {/* Cut to the shape, so that the outline does not make it larger. */}
        {large && <path className="outline" d={symbol.path} />}
      </g>
    </svg>
  );
}

/** The application is working. The sentence says on what. */
export const Loading = ({ children }: { children: ReactNode }) => (
  <div className="loading">
    <Noon large />
    <p role="status">{children}</p>
  </div>
);

/** The noon stands still and the road passes under it: a person has to act, not the application. */
export const OnTheRoad = ({ large = false }: { large?: boolean }) => (
  <span className={large ? 'on-the-road large' : 'on-the-road'} aria-hidden="true">
    <PassengerMark />
    <span className="road" ref={whileSeen}>
      <span className="dashes" />
    </span>
  </span>
);

/** A captain is looked for or is on the way. */
export const Waiting = ({ children }: { children: ReactNode }) => (
  <div className="loading">
    <OnTheRoad large />
    <p role="status">{children}</p>
  </div>
);
