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

/** One that has no ID yet is not the server's. Its name is its own until then. */
type DraftDoor = Point & { id?: string; name: string; isHidden: boolean };
type Draft = { place: Point; doors: DraftDoor[] };
const pointOf = ({ longitude, latitude }: Point): Point => ({ longitude, latitude });
const isSame = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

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

function Place({ place, others, onSaved, onEnded }: Props) {
  const saved = useMemo<Draft>(
    () => ({
      place: pointOf(place),
      doors: place.doors.map(({ id, name, isHidden, ...at }) => ({ id, name, isHidden, ...pointOf(at) })),
    }),
    [place],
  );
  const [kept, setDraft] = useKept<Draft | undefined>(`place ${place.id}`, undefined);
  const draft = kept ?? saved;
  const isChanged = !isSame(draft, saved);
  /** What the next press on the map moves: the place itself, or a door by its number. */
  const [moving, setMoving] = useState<'place' | number>();
  const [name, setName] = useState('');
  const [wrong, setWrong] = useState<TextId>();
  const mapCard = useRef<HTMLDivElement>(null);
  const online = useOnline();
  const { say, toast } = useToast();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  // Chosen once: the map stays under the finger while doors move on it.
  const [view] = useState(() => [
    draft.place,
    ...draft.doors.filter(({ isHidden }) => !isHidden).map(pointOf),
  ]);
  const door = typeof moving === 'number' ? draft.doors[moving] : undefined;

  const change = (next: Partial<Draft>) => {
    setDraft({ ...draft, ...next });
    forgetFailure();
  };
  const choose = (next: 'place' | number | undefined) => {
    setMoving(next);
    if (next !== undefined) bringUp(mapCard.current, 'start');
  };
  const moveTo = (at: Point) => {
    if (moving === 'place') change({ place: pointOf(at) });
    else if (door)
      change({ doors: draft.doors.map((one) => (one === door ? { ...one, ...pointOf(at) } : one)) });
  };
  const add = () => {
    const called = name.trim();
    const shown = draft.doors.filter(({ isHidden }) => !isHidden);
    const problem = !called
      ? 'needsDoorName'
      : shown.some((one) => one.name === called)
        ? 'doorNameTaken'
        : shown.length >= MOST_DOORS
          ? 'tooManyDoors'
          : undefined;
    setWrong(problem);
    if (problem) return;
    // Beside the place, where it is seen and where nobody takes it for the right spot already.
    const at = { longitude: draft.place.longitude + 0.0002, latitude: draft.place.latitude - 0.0001 };
    change({ doors: [...draft.doors, { name: called, isHidden: false, ...at }] });
    setName('');
    choose(draft.doors.length);
  };
  const hide = (at: number) => {
    const one = draft.doors[at];
    if (!one) return;
    setMoving(undefined);
    change({
      doors: one.id
        ? draft.doors.map((other) => (other === one ? { ...one, isHidden: !one.isHidden } : other))
        : draft.doors.filter((other) => other !== one),
    });
  };
  const save = async () => {
    // Only what was changed: somebody else may have moved another door since this page was read.
    const doors = draft.doors.flatMap(({ id, name: called, isHidden, ...rest }): DoorAnswer[] => {
      const at = { ...pointOf(rest), isHidden };
      const was = saved.doors.find((one) => one.id === id);
      if (!id) return [{ name: called, ...at }];
      return was && isSame(at, { ...pointOf(was), isHidden: was.isHidden }) ? [] : [{ id, ...at }];
    });
    const body = { place: draft.place, doors };
    const sent = kept;
    await send(
      body,
      (options) => saveDoors({ path: { id: place.id }, body, ...options }),
      async () => {
        await onSaved();
        setMoving(undefined);
        // What was moved while this was on its way is the next change.
        setDraft((now) => (now === sent ? undefined : now));
        say(<Text id="doorsSaved" />);
      },
    );
  };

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
            chosen={draft.place}
            onPress={moving === undefined ? undefined : moveTo}
            marks={draft.doors.flatMap((one, at) =>
              one.isHidden
                ? []
                : [
                    {
                      id: one.id ?? one.name,
                      at: pointOf(one),
                      ...{ kind: 'place' as const, icon: 'leave' as const, name: one.name, label: one.name },
                      isChosen: at === moving,
                      // While something moves, the whole map takes the press.
                      onPress: moving === undefined ? () => setMoving(at) : undefined,
                    },
                  ],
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
                <b>{place.name}</b>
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
            {draft.doors.length === 0 ? (
              <p className="quiet">
                <Text id="noDoorsYet" />
              </p>
            ) : (
              <ul className="doors">
                {draft.doors.map((one, at) => (
                  <li key={one.id ?? one.name} className="door-row" data-hidden={one.isHidden}>
                    <button
                      type="button"
                      className="door-name"
                      aria-pressed={at === moving}
                      disabled={one.isHidden}
                      onClick={() => choose(at === moving ? undefined : at)}
                    >
                      <b>{one.name}</b>
                      {one.isHidden && (
                        <small>
                          <Text id="customerDoesNotSee" />
                        </small>
                      )}
                      {at === moving && <Icon name="check" />}
                    </button>
                    <button
                      type="button"
                      className="small-button plain"
                      aria-label={textOf(one.id ? (one.isHidden ? 'showDoor' : 'hideDoor') : 'removeDoor', {
                        name: one.name,
                      })}
                      onClick={() => hide(at)}
                    >
                      <Text id={one.id ? (one.isHidden ? 'showIt' : 'hideIt') : 'takeDoorAway'} />
                    </button>
                  </li>
                ))}
              </ul>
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
                <input
                  id="new-door"
                  value={name}
                  maxLength={30}
                  autoComplete="off"
                  placeholder={textOf('newDoorExample')}
                  aria-invalid={wrong !== undefined}
                  aria-describedby="new-door-wrong"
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
            <Text id={online ? 'unsaved' : 'offlineNotSaved'} />
          </b>
          <button
            type="button"
            className="save-undo"
            disabled={isBusy}
            onClick={() => {
              setDraft(undefined);
              setMoving(undefined);
              forgetFailure();
            }}
          >
            <Text id="undo" />
          </button>
          <button
            type="button"
            className="save"
            disabled={!online || isBusy}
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
