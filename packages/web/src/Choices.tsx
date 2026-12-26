import { type ReactNode, useId } from 'react';
import { CURRENCY, digits } from './amount.ts';
import { Bone, Bones } from './Bone.tsx';
import { Icon } from './Icon.tsx';

export type Choice<Value extends string> = {
  value: Value;
  title: ReactNode;
  /** One line that helps to choose. */
  text?: ReactNode;
  /** In minor units. The number is the strongest thing on the card. */
  price?: number;
  /** Why it cannot be chosen now. */
  unavailable?: ReactNode;
};

type Props<Value extends string> = {
  /** What is chosen here, for a screen reader. */
  label: string;
  choices: Choice<Value>[];
  chosen?: Value;
  onChoose: (value: Value) => void;
};

/** Cards of which one is chosen. They are the browser's own radio buttons, so the arrow keys work. */
export function Choices<Value extends string>({ label, choices, chosen, onChoose }: Props<Value>) {
  const name = useId();
  const hasPrice = choices.some(({ price }) => price !== undefined);
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {choices.map(({ value, title, text, price, unavailable }) => (
        <label key={value} className="choice">
          <input
            type="radio"
            name={name}
            checked={value === chosen}
            disabled={Boolean(unavailable)}
            onChange={() => onChoose(value)}
          />
          <span className="choice-words">
            <b>{title}</b> <small>{unavailable ?? text}</small>
          </span>
          {!unavailable && price !== undefined && (
            <span className="choice-price">
              {digits(price)}
              {'\u00a0'}
              <small>{CURRENCY}</small>
            </span>
          )}
          {/* As high as the others, because nobody knows while it loads which one has no price. */}
          {hasPrice && (unavailable || price === undefined) && (
            <span className="choice-price later">{'\u00a0'}</span>
          )}
          <span className={unavailable ? 'tick later' : 'tick'}>
            <Icon name="check" />
          </span>
        </label>
      ))}
    </div>
  );
}

/** As high as the cards that will come, which have a price or not. */
export const LoadingChoices = ({ count, hasPrice }: { count: number; hasPrice: boolean }) => (
  <Bones className="choices" count={count}>
    <div className="choice">
      <span className="choice-words">
        <b>
          <Bone share={58} />
        </b>{' '}
        <small>
          <Bone share={36} />
        </small>
      </span>
      {hasPrice && (
        <span className="choice-price">
          <Bone share={100} />
        </span>
      )}
      {/* Keeps the place of the tick, and does not look like something to press. */}
      <span className="tick later" />
    </div>
  </Bones>
);
