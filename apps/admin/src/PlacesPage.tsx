import {
  addLandmark,
  answerLandmark,
  type LandmarkAnswer,
  type NewLandmark,
  type ReviewedLandmark,
  type ReviewedLandmarks,
  reviewLandmarks,
} from '@nawaina/api-client';
import { Button, Icon, Nothing, Notice, useOnline } from '@nawaina/web';
import { CityMap, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { goTo } from './address.ts';
import { bringUp } from './bring-up.ts';
import { useKept } from './kept.ts';
import type { PageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import { failureText } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

type Type = NewLandmark['type'];
/** Those that the owner chooses between. The open map brings more, which stay as they are. */
const TYPES = [
  ['hospital', 'aHospital'],
  ['mosque', 'aMosque'],
  ['market', 'aMarket'],
  ['school', 'aSchool'],
  ['landmark', 'aRoundabout'],
  ['unknown', 'anotherType'],
] as const satisfies [Type, TextId][];

type City = ReviewedLandmark['city'];
const CITIES = [
  ['azaz', 'placesOfAzaz'],
  ['aleppo', 'placesOfAleppo'],
] as const satisfies [City, TextId][];
/** Before a place is chosen, the middle of the town. */
const TOWNS: Record<City, Point[]> = {
  azaz: [
    { longitude: 37.03, latitude: 36.577 },
    { longitude: 37.062, latitude: 36.597 },
  ],
  aleppo: [
    { longitude: 37.1, latitude: 36.18 },
    { longitude: 37.18, latitude: 36.24 },
  ],
};

export function PlacesPage({ onEnded }: PageProps) {
  const send = useCallback((signal: AbortSignal) => reviewLandmarks({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<ReviewedLandmarks>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {/* What is there stays: somebody may be in the middle of a name when the network comes back. */}
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Places landmarks={data.landmarks} onEnded={onEnded} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

const isAnswered = ({ state }: ReviewedLandmark) => state !== 'to_review';

function Places({ landmarks, onEnded }: PageProps & { landmarks: ReviewedLandmark[] }) {
  // The order stays while somebody answers, so that no row leaves from under the finger.
  const [both, setAll] = useState(() => [
    ...landmarks.filter((one) => !isAnswered(one)),
    ...landmarks.filter(isAnswered),
  ]);
  useEffect(
    () =>
      setAll((before) => {
        const now = new Map(landmarks.map((one) => [one.id, one]));
        const kept = before.flatMap(({ id }) => now.get(id) ?? []);
        return [...kept, ...landmarks.filter(({ id }) => !before.some((one) => one.id === id))];
      }),
    [landmarks],
  );
  // Aleppo has a list of its own, so that neither hides how far the other one is.
  const [city, setCity] = useKept<City>('places-city', 'azaz');
  const hasBoth = both.some((one) => one.city === 'aleppo');
  const shownCity = hasBoth ? city : 'azaz';
  const all = useMemo(() => both.filter((one) => one.city === shownCity), [both, shownCity]);
  const [chosen, setChosen] = useState<string>();
  const [spot, setSpot] = useState<Point>();
  const { say, toast } = useToast();
  const mapCard = useRef<HTMLElement>(null);
  const place = all.find(({ id }) => id === chosen);
  const done = all.filter(isAnswered).length;
  const names = useMemo(() => both.filter(({ state }) => state !== 'hidden'), [both]);
  // It stays where it is when somebody presses the map beside a place to add another one.
  const [view, setView] = useState<Point[]>(TOWNS[shownCity]);

  const show = (next: City) => {
    setCity(next);
    setView(TOWNS[next]);
    setChosen(undefined);
    setSpot(undefined);
  };

  return (
    <>
      {hasBoth && (
        <fieldset className="chips" aria-label={textOf('whichCity')}>
          {CITIES.map(([one, word]) => (
            <button key={one} type="button" aria-pressed={shownCity === one} onClick={() => show(one)}>
              <Text id={word} />
            </button>
          ))}
        </fieldset>
      )}
      {all.length > 0 && (
        <div className="reviewed">
          <p className="quiet">
            <Text id="reviewed" values={{ done, all: all.length }} />
          </p>
          <div aria-hidden="true">
            <i style={{ transform: `scaleX(${done / all.length})` }} />
          </div>
        </div>
      )}
      <div className="two-cards places">
        <section ref={mapCard} className="card roomy place-map" aria-label={textOf('onTheMap')}>
          <CityMap
            view={view}
            names={names}
            chosen={place ?? spot}
            onPress={(at) => {
              setChosen(undefined);
              setSpot(at);
            }}
          />
          {place && (
            <button
              type="button"
              className="small-button plain back-to-list"
              onClick={() => bringUp(document.getElementById(`place-${place.id}`), 'center')}
            >
              <Text id="backToList" values={{ name: place.name }} />
            </button>
          )}
          {spot ? (
            <NewPlace
              at={spot}
              onEnded={onEnded}
              onCancel={() => setSpot(undefined)}
              onAdded={(added) => {
                setAll((now) => [added, ...now]);
                // The server says in which city it lies.
                setCity(added.city);
                setSpot(undefined);
                say(<Text id="placeAdded" values={{ name: added.name }} />);
              }}
            />
          ) : (
            <p className="quiet">
              <Text id="pressToAdd" />
            </p>
          )}
        </section>
        <section className="card roomy" aria-label={textOf('placesPage')}>
          {all.length === 0 ? (
            <Nothing
              picture={<Icon name="place" />}
              title={<Text id="noPlaces" />}
              text={<Text id="noPlacesWhat" />}
            />
          ) : (
            <ul className="place-rows">
              {all.map((one) => (
                <PlaceRow
                  key={one.id}
                  place={one}
                  isChosen={one.id === chosen}
                  onChoose={() => {
                    setChosen(one.id);
                    setView([{ longitude: one.longitude, latitude: one.latitude }]);
                    bringUp(mapCard.current, 'start');
                  }}
                  onAnswered={(answered) =>
                    setAll((before) => before.map((old) => (old.id === answered.id ? answered : old)))
                  }
                  onEnded={onEnded}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
      {toast}
    </>
  );
}

type RowProps = PageProps & {
  place: ReviewedLandmark;
  isChosen: boolean;
  onChoose: () => void;
  onAnswered: (place: ReviewedLandmark) => void;
};

/** Each answer is saved at once and alone, and is shown as given only when the server has it. */
function PlaceRow({ place, isChosen, onChoose, onAnswered, onEnded }: RowProps) {
  const [isNaming, setNaming] = useState(false);
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const { id, name, nicknames, type, state } = place;

  const answer = async (said: Pick<LandmarkAnswer, 'state'> & Partial<LandmarkAnswer>) => {
    // Only what was said: somebody else may have changed the name since this page was read.
    const body = said;
    const saved = await send(body, (options) => answerLandmark({ path: { id }, body, ...options }));
    if (!saved) return;
    setNaming(false);
    onAnswered(saved);
  };
  const choice = (word: TextId, isPressed: boolean, onPress: () => void) => (
    <button type="button" aria-pressed={isPressed} disabled={!online} onClick={onPress}>
      <Text id={word} />
    </button>
  );

  return (
    <li id={`place-${id}`} className="place-row" data-hidden={state === 'hidden'} aria-busy={isBusy}>
      <div className="place-name">
        <b>{name}</b>
        <span className="place-links">
          <button type="button" className="quiet-link" aria-pressed={isChosen} onClick={onChoose}>
            <Text id="whereIsIt" />
          </button>
          {state !== 'hidden' && (
            <button type="button" className="quiet-link" onClick={() => goTo(`/places/${id}`)}>
              <Text id="itsDoors" />
            </button>
          )}
        </span>
      </div>
      {nicknames.length > 0 && !isNaming && (
        <p className="quiet">
          <Text id="alsoCalled" values={{ names: nicknames.join('، ') }} />
        </p>
      )}
      <fieldset className="chips" aria-label={textOf('answerFor', { name })}>
        {choice('right', state === 'shown' && !isNaming, () => answer({ state: 'shown' }))}
        {choice('otherName', isNaming, () => setNaming(!isNaming))}
        {choice('remove', state === 'hidden' && !isNaming, () => answer({ state: 'hidden' }))}
      </fieldset>
      {isNaming && (
        <Naming place={place} isBusy={isBusy} onSave={(words) => answer({ ...words, state: 'shown' })} />
      )}
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
    </li>
  );
}

const listOf = (typed: string) =>
  typed
    .split(/[،,\n]/)
    .map((name) => name.trim())
    .filter(Boolean)
    .slice(0, 10);

type NamingProps = {
  place: ReviewedLandmark;
  isBusy: boolean;
  onSave: (words: { name: string; nicknames: string[]; type: Type }) => void;
};
function Naming({ place, isBusy, onSave }: NamingProps) {
  const [name, setName] = useState(place.name);
  const [others, setOthers] = useState(place.nicknames.join('، '));
  const [type, setType] = useState(place.type);
  const online = useOnline();
  return (
    <div className="fields">
      <TextLine label="usualName" value={name} onChange={setName} isFirst />
      <TextLine
        label="otherNames"
        value={others}
        onChange={setOthers}
        most={300}
        below={<Text id="otherNamesWhat" />}
      />
      <TypeChoice type={type} onChoose={setType} />
      <Button
        busy={isBusy}
        offline={!online}
        missing={name.trim() ? undefined : <Text id="needsPlaceName" />}
        onPress={() => onSave({ name: name.trim(), nicknames: listOf(others), type: type as Type })}
      >
        <Text id="saveName" />
      </Button>
    </div>
  );
}

type NewPlaceProps = PageProps & {
  at: Point;
  onAdded: (place: ReviewedLandmark) => void;
  onCancel: () => void;
};
function NewPlace({ at, onAdded, onCancel, onEnded }: NewPlaceProps) {
  const [name, setName] = useState('');
  const [others, setOthers] = useState('');
  const [type, setType] = useState<string>('unknown');
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const save = async () => {
    const body = { ...at, name: name.trim(), nicknames: listOf(others), type: type as Type };
    const added = await send(body, (options) => addLandmark({ body, ...options }));
    if (added) onAdded(added);
  };
  return (
    <div className="fields">
      <TextLine label="newPlaceName" value={name} onChange={setName} isFirst />
      <TypeChoice type={type} onChoose={setType} />
      <TextLine
        label="otherNames"
        value={others}
        onChange={setOthers}
        most={300}
        below={<Text id="otherNamesWhat" />}
      />
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <Button
        busy={isBusy}
        offline={!online}
        missing={name.trim() ? undefined : <Text id="needsPlaceName" />}
        onPress={save}
      >
        <Text id="addPlace" />
      </Button>
      {!isBusy && (
        <Button kind="quiet" onPress={onCancel}>
          <Text id="cancel" />
        </Button>
      )}
    </div>
  );
}

type TextLineProps = {
  label: TextId;
  value: string;
  onChange: (value: string) => void;
  most?: number;
  below?: ReactNode;
  /** It takes the keyboard when it appears, because a press on a button or the map opened it. */
  isFirst?: boolean;
};
function TextLine({ label, value, onChange, most = 80, below, isFirst = false }: TextLineProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isFirst) input.current?.focus();
  }, [isFirst]);
  return (
    <div className="text-line">
      <label htmlFor={id}>
        <Text id={label} />
      </label>
      <input
        ref={input}
        id={id}
        value={value}
        maxLength={most}
        autoComplete="off"
        aria-describedby={below ? `${id}-below` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {below && <small id={`${id}-below`}>{below}</small>}
    </div>
  );
}

const TypeChoice = ({ type, onChoose }: { type: string; onChoose: (type: Type) => void }) => (
  <fieldset className="chips wrapping" aria-label={textOf('typeOfPlace')}>
    {TYPES.map(([one, word]) => (
      <button key={one} type="button" aria-pressed={type === one} onClick={() => onChoose(one)}>
        <Text id={word} />
      </button>
    ))}
  </fieldset>
);
