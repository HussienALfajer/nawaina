import {
  type DoorAnswer,
  type ReviewedLandmark,
  type ReviewedLandmarks,
  reviewLandmarks,
  saveDoors,
} from '@nawaina/api-client';
import { Button, Icon, Nothing, Notice, useOnline } from '@nawaina/web';
import { CityMap, type NamedPoint, type Point } from '@nawaina/web/map';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { goTo } from './address.ts';
import { bringUp } from './bring-up.ts';
import { useKept } from './kept.ts';
import type { OnePageProps, PageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import { type Failure, failureText } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** One place: the point that prices are measured to, and its doors with their names (RIDE-44). */
export function PlacePage({ id, onTitle, onEnded }: OnePageProps) {
  const read = useCallback((signal: AbortSignal) => reviewLandmarks({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<ReviewedLandmarks>(read, onEnded);
  const online = useOnline();
  const place = data?.landmarks.find((one) => one.id === id);
  const name = place?.name;
  useEffect(() => {
    if (name) onTitle(name);
  }, [name, onTitle]);
  const others = useMemo(
    () => data?.landmarks.filter((one) => one.id !== id && one.state !== 'hidden') ?? [],
    [data, id],
  );
  return (
    <>
      <OfflineBar at={at} />
      {place ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Place key={id} place={place} others={others} onSaved={again} onEnded={onEnded} />
        </>
      ) : data ? (
        <div className="card">
          <Nothing
            picture={<Icon name="place" />}
            title={<Text id="noSuchPlace" />}
            text={<Text id="noSuchPlaceWhat" />}
          >
            <Button onPress={() => goTo('/places')}>
              <Text id="toPlaces" />
            </Button>
          </Nothing>
        </div>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

/**
 * Only what this person changed, laid over what the server says now: somebody else may move the place or another door
 * meanwhile, and that stays. A door that is new has no ID yet and is known by its name, and no point until somebody
 * has shown one.
 */
type Changes = {
  place?: Point | undefined;
  doors: Record<string, { at?: Point | undefined; isHidden?: boolean | undefined }>;
  added: { name: string; at?: Point | undefined }[];
};
type ShownDoor = { key: string; id?: string; name: string; isHidden: boolean; at: Point | undefined };
const NOTHING: Changes = { doors: {}, added: [] };
const pointOf = ({ longitude, latitude }: Point): Point => ({ longitude, latitude });
const isSame = (one: Point | undefined, other: Point) =>
  one === undefined || (one.longitude === other.longitude && one.latitude === other.latitude);

/** What of it the server does not have yet. Nothing when all of it is there. */
function stillChanged({ place, doors, added }: Changes, now: ReviewedLandmark): Changes | undefined {
  const left: Changes = { doors: { ...doors }, added: [] };
  for (const one of added) {
    // Its answer was lost, or somebody added one with this name. It is the same door, which only stands elsewhere.
    const there = now.doors.find(
      ({ id, name, isHidden }) => name === one.name && !isHidden && !doors[id]?.isHidden,
    );
    if (there) left.doors[there.id] = { at: one.at, ...left.doors[there.id] };
    else left.added.push(one);
  }
  for (const { id, isHidden, ...at } of now.doors) {
    const change = left.doors[id];
    if (change && isSame(change.at, at) && (change.isHidden ?? isHidden) === isHidden) delete left.doors[id];
  }
  if (!isSame(place, now)) left.place = place;
  return left.place || left.added.length || Object.keys(left.doors).length ? left : undefined;
}

const MOST_DOORS = 8;
const WRONG: Record<string, TextId> = {
  door_too_far: 'doorTooFar',
  too_many_doors: 'tooManyDoors',
  door_name_taken: 'doorNameTaken',
};
const whyNot = (failure: Failure) => {
  const id = WRONG[failure.problem?.reason ?? ''];
  return id ? <Text id={id} /> : failureText(failure);
};

type Props = PageProps & { place: ReviewedLandmark; others: NamedPoint[]; onSaved: () => Promise<void> };

function Place({ place: read, others, onSaved, onEnded }: Props) {
  // The answer to a save counts until the list has been read again, also when that fails.
  const [answer, setAnswer] = useState<{ insteadOf: ReviewedLandmark; is: ReviewedLandmark }>();
  const saved = answer?.insteadOf === read ? answer.is : read;
  const [kept, setKept] = useKept<Changes | undefined>(`place ${read.id}`, undefined);
  const changes = (kept && stillChanged(kept, saved)) ?? NOTHING;
  const isChanged = changes !== NOTHING;
  const place = changes.place ?? pointOf(saved);
  const doors: ShownDoor[] = [
    ...saved.doors.map(({ id, name, isHidden, ...at }) => ({
      ...{ key: id, id, name },
      ...{ isHidden: changes.doors[id]?.isHidden ?? isHidden, at: changes.doors[id]?.at ?? pointOf(at) },
    })),
    ...changes.added.map(({ name, at }) => ({ key: `new ${name}`, name, isHidden: false, at })),
  ];
  const shown = doors.filter(({ isHidden }) => !isHidden);
  const isPut = doors.every(({ at }) => at);
  /** What the next press on the map moves: the place itself, or a door. */
  const [moving, setMoving] = useState<string>();
  const [name, setName] = useState('');
  const [wrong, setWrong] = useState<TextId>();
  const mapCard = useRef<HTMLDivElement>(null);
  const online = useOnline();
  const { say, toast } = useToast();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  // Chosen once: the map stays under the finger while doors move on it.
  const [view] = useState(() => [place, ...shown.flatMap(({ at }) => at ?? [])]);
  const door = doors.find(({ key }) => key === moving);

  const change = (next: Partial<Changes>) => {
    const all = { ...changes, ...next };
    // What was taken back is no change any more. While a save is on its way it is one again.
    setKept(isBusy ? all : stillChanged(all, saved));
    forgetFailure();
  };
  const changeDoor = ({ id, name: called }: ShownDoor, next: Changes['doors'][string]) =>
    id
      ? change({ doors: { ...changes.doors, [id]: { ...changes.doors[id], ...next } } })
      : change({
          added: changes.added.map((one) => (one.name === called ? { ...one, at: next.at ?? one.at } : one)),
        });
  const choose = (next: string | undefined) => {
    setMoving(next);
    if (next !== undefined) bringUp(mapCard.current, 'start');
  };
  const moveTo = (to: Point) => {
    if (moving === 'place') change({ place: pointOf(to) });
    else if (door) changeDoor(door, { at: pointOf(to) });
  };
  const add = () => {
    // As the server writes it, so that the saved door is known by its name.
    const called = name.replace(/\s+/g, ' ').trim();
    const problem = !called
      ? 'needsDoorName'
      : shown.some((one) => one.name === called)
        ? 'doorNameTaken'
        : shown.length >= MOST_DOORS
          ? 'tooManyDoors'
          : undefined;
    setWrong(problem);
    if (problem) return;
    change({ added: [...changes.added, { name: called }] });
    setName('');
    choose(`new ${called}`);
  };
  const hide = (one: ShownDoor) => {
    setMoving(undefined);
    if (one.id) changeDoor(one, { isHidden: !one.isHidden });
    else change({ added: changes.added.filter((other) => other.name !== one.name) });
  };
  const save = async () => {
    const body = {
      ...(changes.place && { place: changes.place }),
      // Of a door only the half that this person changed: somebody else may have changed the other one.
      doors: [
        ...Object.entries(changes.doors).map(
          ([id, { at, isHidden }]): DoorAnswer => ({
            id,
            ...at,
            ...(isHidden !== undefined && { isHidden }),
          }),
        ),
        ...changes.added.flatMap(({ name: called, at }): DoorAnswer[] =>
          at ? [{ name: called, ...at, isHidden: false }] : [],
        ),
      ],
    };
    await send(
      body,
      (options) => saveDoors({ path: { id: read.id }, body, ...options }),
      async (is) => {
        setAnswer({ insteadOf: read, is });
        setMoving(undefined);
        // What was moved while this was on its way is the next change.
        setKept((now) => now && stillChanged(now, is));
        say(<Text id="doorsSaved" />);
        await onSaved();
      },
    );
  };
  // What the server has by now is forgotten, or it would undo the next change of somebody else.
  useEffect(() => {
    if (!isBusy) setKept((now) => now && stillChanged(now, saved));
  }, [isBusy, saved, setKept]);
  // Somebody else has added it, or the answer to this person was lost. With the list of now it is a door that moved.
  const isTaken = failure?.problem?.reason === 'door_name_taken';
  const readAgain = useRef(onSaved);
  readAgain.current = onSaved;
  useEffect(() => {
    if (isTaken) void readAgain.current();
  }, [isTaken]);

  return (
    <>
      <div className="two-cards places">
        <section className="card roomy place-map door-map" aria-label={textOf('onTheMap')}>
          <div ref={mapCard} className="moving">
            <p role="status">
              {door ? (
                <Text id="pressToMoveDoor" values={{ name: door.name }} />
              ) : (
                <Text id={moving === 'place' ? 'pressToMovePlace' : 'chooseToMove'} />
              )}{' '}
              {moving !== undefined && (
                <small className="only-keys">
                  <Text id="orWithArrows" />
                </small>
              )}
            </p>
            {moving !== undefined && (
              <button type="button" className="small-button" onClick={() => setMoving(undefined)}>
                <Text id="movingDone" />
              </button>
            )}
          </div>
          <CityMap
            view={view}
            names={others}
            chosen={place}
            onPress={moving === undefined ? undefined : moveTo}
            moving={
              moving === undefined
                ? undefined
                : { at: door?.at ?? place, name: door?.name ?? saved.name, onMove: moveTo }
            }
            marks={shown.flatMap((one) =>
              one.at
                ? [
                    {
                      ...{ id: one.key, at: one.at, name: one.name, label: one.name },
                      ...{ kind: 'place' as const, icon: 'leave' as const, isChosen: one.key === moving },
                      // While something moves, the whole map takes the press.
                      onPress: moving === undefined ? () => setMoving(one.key) : undefined,
                    },
                  ]
                : [],
            )}
          />
        </section>
        <div className="card-column">
          <section className="card roomy" aria-labelledby="the-place">
            <h2 id="the-place">
              <Text id="thePlace" />
            </h2>
            <div className="door-row">
              <span>
                <b>{saved.name}</b>
                <small className="quiet">
                  <Text id="priceFromHere" />
                </small>
              </span>
              <button
                type="button"
                className="small-button plain"
                aria-label={textOf('movePlace')}
                aria-pressed={moving === 'place'}
                onClick={() => choose(moving === 'place' ? undefined : 'place')}
              >
                <Text id="moveIt" />
              </button>
            </div>
          </section>
          <section className="card roomy" aria-labelledby="its-doors">
            <h2 id="its-doors">
              <Text id="itsDoors" />
            </h2>
            {doors.length === 0 ? (
              <p className="quiet">
                <Text id="noDoorsYet" />
              </p>
            ) : (
              <ul className="doors">
                {doors.map((one) => {
                  // The first one that customers see is the main entrance, for the apps and for the server (RIDE-44).
                  const isMain = shown.length > 1 && one === shown[0];
                  const below: TextId | undefined = one.isHidden
                    ? 'customerDoesNotSee'
                    : !one.at
                      ? 'notPutYet'
                      : isMain
                        ? 'forWhoDoesNotKnow'
                        : undefined;
                  const act = one.at ? 'moveIt' : 'putIt';
                  return (
                    <li key={one.key} className="door-row" data-hidden={one.isHidden}>
                      <span>
                        <b>{one.name}</b>
                        {below && (
                          <small className="quiet">
                            <Text id={below} />
                          </small>
                        )}
                      </span>
                      {!one.isHidden && (
                        <button
                          type="button"
                          className="small-button plain"
                          aria-label={textOf(one.at ? 'moveDoor' : 'putDoor', { name: one.name })}
                          aria-pressed={one.key === moving}
                          onClick={() => choose(one.key === moving ? undefined : one.key)}
                        >
                          <Text id={act} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="small-button plain"
                        aria-label={textOf(one.id ? (one.isHidden ? 'showDoor' : 'hideDoor') : 'removeDoor', {
                          name: one.name,
                        })}
                        onClick={() => hide(one)}
                      >
                        <Text id={one.id ? (one.isHidden ? 'showIt' : 'hideIt') : 'takeDoorAway'} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {shown.length === 1 && (
              <p className="quiet">
                <Text id="oneDoorWhat" />
              </p>
            )}
            <form
              className="fields"
              onSubmit={(event) => {
                event.preventDefault();
                add();
              }}
            >
              <div className="text-line">
                <label htmlFor="new-door">
                  <Text id="newDoor" />
                </label>
                <small id="new-door-where" className="quiet">
                  <Text id="doorsNear" />
                </small>
                <input
                  id="new-door"
                  value={name}
                  maxLength={30}
                  autoComplete="off"
                  placeholder={textOf('newDoorExample')}
                  aria-invalid={wrong !== undefined}
                  aria-describedby="new-door-where new-door-wrong"
                  onChange={(event) => {
                    setName(event.target.value);
                    setWrong(undefined);
                  }}
                />
                <p id="new-door-wrong" className="wrong" aria-live="polite">
                  {wrong && <Text id={wrong} />}
                </p>
              </div>
              <button type="submit" className="small-button">
                <Text id="addDoor" />
              </button>
            </form>
          </section>
        </div>
      </div>
      {isChanged && (
        <section className="save-bar" aria-label={textOf('unsaved')}>
          {failure && <Notice kind="error">{whyNot(failure)}</Notice>}
          <b role="status">
            <Text id={online ? (isPut ? 'unsaved' : 'putDoorsFirst') : 'offlineNotSaved'} />
          </b>
          <button
            type="button"
            className="save-undo"
            disabled={isBusy}
            onClick={() => {
              setKept(undefined);
              setMoving(undefined);
              forgetFailure();
            }}
          >
            <Text id="undo" />
          </button>
          <button
            type="button"
            className="save"
            disabled={!online || isBusy || !isPut}
            aria-busy={isBusy}
            onClick={save}
          >
            <Text id={online ? 'save' : 'waitsForInternet'} />
          </button>
        </section>
      )}
      {toast}
    </>
  );
}
