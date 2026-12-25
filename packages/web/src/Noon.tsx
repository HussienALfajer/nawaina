import { useId } from 'react';
import { symbol, wave } from './look/shapes.generated.ts';

/** Loading (D-023): the noon fills with yellow up to the head and empties again. For a dark circle. */
export function Noon() {
  const shape = useId();
  return (
    <svg className="noon" viewBox={`0 0 ${symbol.width} ${symbol.height}`} aria-hidden="true">
      <clipPath id={shape}>
        <path d={symbol.path} clipRule="evenodd" />
      </clipPath>
      <g clipPath={`url(#${shape})`}>
        <rect width={symbol.width} height={symbol.height} />
        <g className="level">
          <path className="wave" d={wave} />
        </g>
      </g>
    </svg>
  );
}
