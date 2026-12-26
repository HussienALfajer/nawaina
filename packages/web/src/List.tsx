import type { ReactNode } from 'react';
import { Bone, Bones } from './Bone.tsx';
import { Icon } from './Icon.tsx';
import { places } from './look/shapes.generated.ts';

const lookOf = (type: string) =>
  Object.hasOwn(places, type) ? places[type as keyof typeof places] : places.unknown;

/** The name of its colour among the variables of the look, for what is drawn on a map. */
export const placeColour = (type: string): string => lookOf(type).colour;

/** The icon of a place on its colour. A type that a newer server sends gets the pin. */
export function PlaceTile({ type }: { type: string }) {
  const { icon, colour } = lookOf(type);
  return (
    <span className="tile" data-place={type} style={{ background: `var(${colour})` }}>
      <Icon name={icon} />
    </span>
  );
}

type Row = {
  place: string;
  title: ReactNode;
  text?: ReactNode;
  end?: ReactNode;
  onPress: () => void;
};

/** One line of a list. All of it is pressed. */
export const Row = ({ place, title, text, end, onPress }: Row) => (
  <button type="button" className="row" onClick={onPress}>
    <PlaceTile type={place} />
    <span className="row-words">
      <b>{title}</b> <small>{text}</small>
    </span>
    {end && <span className="row-end">{end}</span>}
  </button>
);

export const List = ({ children }: { children: ReactNode }) => <div className="list">{children}</div>;

/** As high as the rows that will come, which have an `end` or not. */
export const LoadingList = ({ count, hasEnd }: { count: number; hasEnd: boolean }) => (
  <Bones className="list" count={count}>
    <div className="row">
      <span className="tile" />
      <span className="row-words">
        <b>
          <Bone share={62} />
        </b>{' '}
        <small>
          <Bone share={34} />
        </small>
      </span>
      {hasEnd && (
        <span className="row-end">
          <Bone share={100} />
        </span>
      )}
    </div>
  </Bones>
);

type Nothing = {
  /** Its icon at 40, the tile of a place, or the outline of a seat. */
  picture: ReactNode;
  title: ReactNode;
  /** What to do now. */
  text: ReactNode;
  /** A button, where something can be done here. */
  children?: ReactNode;
};

/** In place of content that does not exist, or that could not be opened. */
export const Nothing = ({ picture, title, text, children }: Nothing) => (
  <div className="nothing">
    {picture}
    <p role="status">
      <strong>{title}</strong> {text}
    </p>
    {children}
  </div>
);
