import { useId } from 'react';
import { icons, symbol } from './look/shapes.generated.ts';

export type IconName = keyof typeof icons;
type Drawing = { line?: string; solid?: string; chosen?: string };

type Props = {
  name: IconName;
  /** Only where one of several is chosen: its yellow layer rises when this turns true. */
  chosen?: boolean;
};

/** An icon in the colour of the text around it. It never stands without its word, so nobody reads it out. */
export function Icon({ name, chosen }: Props) {
  const area = useId();
  const drawing: Drawing = icons[name];
  const filled = chosen === undefined ? undefined : drawing.chosen;
  const lines = drawing.line && <path d={drawing.line} />;
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" data-chosen={chosen}>
      {filled && (
        <g className="chosen-layer">
          <path className="chosen-area" d={filled} />
        </g>
      )}
      {lines}
      {drawing.solid && <path className="solid" d={drawing.solid} />}
      {filled && (
        // At night the lines are white, which nobody sees on yellow. There they are black.
        <g className="chosen-layer">
          <clipPath id={area}>
            <path d={filled} />
          </clipPath>
          <g className="on-chosen" clipPath={`url(#${area})`}>
            {lines}
          </g>
        </g>
      )}
    </svg>
  );
}

/** The noon, which stands for the passenger, in the colour of the text around it. */
export const PassengerMark = () => (
  <svg className="symbol" viewBox={`0 0 ${symbol.width} ${symbol.height}`} aria-hidden="true">
    <path d={symbol.path} fillRule="evenodd" />
  </svg>
);
