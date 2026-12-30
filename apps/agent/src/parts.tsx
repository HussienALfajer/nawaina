import type { FoundCaptain } from '@nawaina/api-client';
import { amount, digits, Icon, textOf as sharedTextOf } from '@nawaina/web';
import type { ReactNode } from 'react';
import privateCar from '../../../packages/mobile/cars/private.webp';
import taxi from '../../../packages/mobile/cars/taxi.webp';
import { Text, textOf } from './texts.ts';

/** `2%`, from tenths of a percent. */
export const Rate = ({ of }: { of: number }) => <bdi dir="ltr">{of / 10}%</bdi>;

/** A large amount, with its currency beside it. */
export const Big = ({ of }: { of: number }) => (
  <div className="price">
    <bdi dir="ltr">{digits(of)}</bdi> <small>{amount(0).replace(/^0\s/, '')}</small>
  </div>
);

export const Head = ({ title, onBack }: { title: ReactNode; onBack: () => void }) => (
  <header className="head">
    <button type="button" className="back" aria-label={textOf('back')} onClick={onBack}>
      <Icon name="forward" />
    </button>
    <h1>{title}</h1>
  </header>
);

export const Pair = ({ name, children }: { name: ReactNode; children: ReactNode }) => (
  <div className="pair">
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
);

export const Chevron = () => (
  <span className="chevron">
    <Icon name="onward" />
  </span>
);

/** Whom the money is from: the agent compares the car in front of the shop with it. */
export const CaptainCard = ({ captain, children }: { captain: FoundCaptain; children?: ReactNode }) => (
  <div className="card captain">
    <img src={captain.vehicleType === 'taxi' ? taxi : privateCar} alt="" width="72" />
    <span className="words">
      <b className="name">
        {captain.firstName} {captain.lastName}
      </b>
      <small>
        {captain.model}، <bdi>{captain.plate}</bdi>
      </small>
    </span>
    {children && <b className="end">{children}</b>}
  </div>
);

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
/** Adds a digit or takes one back. */
export type Press = (change: (value: string) => string) => void;

/** Our own keys, so that the page never jumps when a keyboard opens. A real one works too. */
export function Keys({ onPress, plus = false }: { onPress: Press; plus?: boolean }) {
  const key = (name: string, change: (value: string) => string, label?: ReactNode) => (
    <button
      type="button"
      key={name}
      aria-label={label ? name : undefined}
      // The field keeps the keyboard's place.
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => onPress(change)}
    >
      {label ?? name}
    </button>
  );
  const add = (digit: string) => key(digit, (value) => value + digit);
  return (
    <div className="keys" dir="ltr">
      {KEYS.map(add)}
      {plus ? key('+', () => '+') : <span />}
      {add('0')}
      {key(textOf('erase'), (value) => value.slice(0, -1), <Icon name="erase" />)}
    </div>
  );
}

/** The shape of what comes, so that nothing jumps. */
export const Bones = ({ hero = false }: { hero?: boolean }) => (
  <div className="bones" aria-busy="true">
    <p role="status">{sharedTextOf('loading')}</p>
    {hero && <span className="bone large" />}
    <div className="card lines">
      {[1, 2, 3, 4].map((at) => (
        <div className="line" key={at}>
          <span className="words">
            <span className="bone" />
            <span className="bone short" />
          </span>
          <span className="bone end" />
        </div>
      ))}
    </div>
  </div>
);

export const LeftTries = ({ count }: { count: number }) => (
  <Text id={count === 1 ? 'leftOne' : count === 2 ? 'leftTwo' : 'leftFew'} values={{ count }} />
);
