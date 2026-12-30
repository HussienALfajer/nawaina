import name from '@nawaina/brand/logo/svg/nawaina-name-yellow.svg';
import { calm, move, PassengerMark, textOf as sharedTextOf } from '@nawaina/web';
import type { ReactNode } from 'react';
import azaz from './azaz.json';
import { Text } from './texts.ts';

/** Seconds of the first car there and back, and how much longer each next one takes. */
const DRIVE = { first: 14, more: 5, ahead: 4 };

/** The streets of Azaz with five cars on them. Drawn once: only the cars move. */
const City = () => (
  <svg className="city" viewBox={azaz.view} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {azaz.streets.map((path, at) => (
      <path key={path} d={path} className={`street street-${at + 1}`} />
    ))}
    {azaz.ways.slice(0, 2).map((way) => (
      <path key={way} d={way} className="way" />
    ))}
    {azaz.ways.map((way, at) => (
      <g
        key={way}
        className="car"
        transform={calm() ? way.replace(/^M(\S+) (\S+).*/, 'translate($1 $2)') : undefined}
      >
        <circle r="9" />
        <path d="M-5 3v-3l1.5-3.5h7L5 0v3z" />
        {!calm() && (
          <animateMotion
            path={way}
            dur={`${DRIVE.first + at * DRIVE.more}s`}
            begin={`${-at * DRIVE.ahead}s`}
            repeatCount="indefinite"
            keyPoints="0;1;0"
            keyTimes="0;.5;1"
            calcMode="linear"
          />
        )}
      </g>
    ))}
  </svg>
);

/** Everything outside the panel: the city on one side, what has to be typed on the other. */
export const Entrance = ({ children }: { children: ReactNode }) => (
  <div className="entrance">
    <aside>
      <City />
      <div className="city-veil" />
      <div className="entrance-brand">
        <PassengerMark />
        <img src={name} alt={sharedTextOf('brand')} />
      </div>
      <div className="entrance-words">
        <h2>{sharedTextOf('admin')}</h2>
        <p>
          <Text id="about" />
        </p>
      </div>
      <small dir="ltr">
        {sharedTextOf("mapCredit")}
      </small>
    </aside>
    <main>{children}</main>
  </div>
);

/** The form leaves, the black area grows across it, and the panel is there. Resolves when it is. */
export async function leaveEntrance(): Promise<void> {
  const entrance = document.querySelector('.entrance');
  const aside = entrance?.querySelector('aside');
  if (!entrance || !aside || calm()) return;
  move(
    entrance.querySelector('main'),
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: 'translateX(-40px)' },
    ],
    'form-leaves',
    { fill: 'both' },
  );
  const rest = entrance.clientWidth - aside.clientWidth;
  move(aside, [{ marginInlineEnd: '0px' }, { marginInlineEnd: `${-rest}px` }], 'panel-grows', {
    fill: 'both',
    easing: 'cubic-bezier(.5, 0, .2, 1)',
  });
  // Nothing visible. Its end is the moment to change the page.
  await move(entrance, [{}, {}], 'panel-entered')?.finished.catch(() => {});
}
