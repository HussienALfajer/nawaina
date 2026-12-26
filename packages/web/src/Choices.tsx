import { type ReactNode, useId } from 'react';
import { Bone, Bones } from './Bone.tsx';
import { Icon } from './Icon.tsx';

export type Choice<Value extends string> = {
  value: Value;
  title: ReactNode;
  /** One line that helps to choose. */
  text?: ReactNode;
  /** At the end of the card, such as the price. */
  end?: ReactNode;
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
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {choices.map(({ value, title, text, end, unavailable }) => (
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
          {!unavailable && end && <span className="choice-end">{end}</span>}
          {!unavailable && (
            <span className="tick">
              <Icon name="check" />
            </span>
          )}
        </label>
      ))}
    </div>
  );
}

/** As high as the cards that will come. */
export const LoadingChoices = ({ count }: { count: number }) => (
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
      <span className="tick" />
    </div>
  </Bones>
);
