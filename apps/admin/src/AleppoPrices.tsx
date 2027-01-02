import {
  type AleppoTables,
  approveAleppoTable,
  type Landmark,
  previewAleppoTable,
  readAleppoTables,
  readLandmarks,
  readTariffs,
} from '@nawaina/api-client';
import { Button, CURRENCY, digits, Icon, Notice, Rolling, Sheet, useOnline } from '@nawaina/web';
import { CityMap, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { goTo } from './address.ts';
import {
  type AleppoChange,
  type AleppoDraft,
  aleppoChanges,
  aleppoDraftOf,
  type DraftPoint,
  hasWrong,
  isCash,
  isElsewhere,
  wholeOf,
} from './aleppo-draft.ts';
import { useKept } from './kept.ts';
import type { PersonalPageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import { amountOnly, minorOf, VEHICLES, type Vehicle } from './prices-draft.ts';
import { ask, type Failure, hasFailed } from './request.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { digitsOf } from './typed.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { usePreview } from './use-preview.ts';
import { useSend } from './use-send.ts';
import { History, momentOf, NotApproved, NotWorkedOut, type Start, StartChoice } from './versions.tsx';

/** «أعزاز وحلب»: one published price for each point, and how dear each kilometre beyond it is (RIDE-43). */
export function AleppoPrices({ person, onEnded }: PersonalPageProps) {
  const send = useCallback((signal: AbortSignal) => readAleppoTables({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<AleppoTables>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Prices tables={data} person={person} onApproved={again} onEnded={onEnded} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

const CARS: Record<Vehicle, TextId> = { taxi: 'taxiShort', private: 'privateShort' };
/** Of the example: a house 3 km further than the point, and one before it. */
const EXAMPLES = [
  { id: 'exampleFurther', metres: 3_000 },
  { id: 'exampleNearer', metres: 0 },
] as const;
/** While there are not two points to show, the middle of the city. */
const ALEPPO: Point[] = [
  { longitude: 37.1, latitude: 36.18 },
  { longitude: 37.18, latitude: 36.24 },
];

const whatOf = ({ point, part }: AleppoChange): string =>
  part === 'place'
    ? (point?.name ?? '')
    : part === 'furtherKm' || part === 'penalty'
      ? textOf(part === 'furtherKm' ? 'furtherKm' : 'aleppoPenalty')
      : textOf('pointAndCar', { point: point?.name ?? '', car: textOf(CARS[part]) });
/** Why the server would not take it, where it is something that stands on this page. */
const whyNot = ({ problem }: Failure): TextId | undefined =>
  problem?.reason === 'point_gone'
    ? 'pointGone'
    : problem?.code === 'no_route'
      ? 'pointWithoutRoad'
      : problem?.code === 'transition_refused' && problem.reason !== 'rises_now'
        ? 'pointMoved'
        : undefined;

type Kept = AleppoDraft & { basedOn: string | null };
type PricesProps = PersonalPageProps & { tables: AleppoTables; onApproved: () => Promise<void> };

function Prices({ tables, person, onApproved, onEnded }: PricesProps) {
  const { inForce, waiting, latest, history } = tables;
  // The one that will count in the end, so that a change goes on from what was announced last.
  const newest = waiting.at(-1) ?? inForce ?? undefined;
  const saved = useMemo(() => aleppoDraftOf(newest), [newest]);
  const [kept, setDraft] = useKept<Kept | undefined>('aleppo-prices', undefined);
  const draft = kept ?? saved;
  const { points, furtherKm, penalty } = draft;
  const [isAdding, setAdding] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [chosenStart, setStart] = useState<Start>();
  const [other, setOther] = useState<string>();
  /** The example follows the price that somebody is at. */
  const [shown, setShown] = useState<{ landmarkId?: string; car: Vehicle }>({ car: 'taxi' });
  const [furtherMetres, setFurther] = useState<number>(EXAMPLES[0].metres);
  const online = useOnline();
  const { say, toast } = useToast();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);

  const change = (next: Partial<AleppoDraft>) => {
    setDraft({ points, furtherKm, penalty, basedOn: kept ? kept.basedOn : latest, ...next });
    forgetFailure();
  };
  const type = (point: DraftPoint, car: Vehicle, typed: string) =>
    change({ points: points.map((one) => (one === point ? { ...one, [car]: digitsOf(typed, 6) } : one)) });

  const whole = useMemo(() => wholeOf(draft), [draft]);
  const examplePoint = Math.max(
    0,
    points.findIndex(({ landmarkId }) => landmarkId === shown.landmarkId),
  );
  const {
    preview,
    isFresh,
    failure: notWorkedOut,
    again: workOutAgain,
  } = usePreview(
    whole && { ...whole, furtherMetres, examplePoint, exampleType: shown.car },
    (body) => (signal) => previewAleppoTable({ body, signal }),
    onEnded,
  );
  /** Known until the next answer, so that the bar at the bottom does not come and go while it is on its way. */
  const places = useRef(new Map<string, Point>());
  if (isFresh) {
    for (const [at, { landmarkId }] of points.entries()) {
      const place = preview?.places[at];
      if (place) places.current.set(landmarkId, place);
    }
  }
  /** Where each point stands now. One that was moved on its own page is measured anew by the next table. */
  const placeNow = ({ landmarkId, longitude, latitude }: DraftPoint): Point =>
    places.current.get(landmarkId) ?? { longitude, latitude };
  const isTyped = numbersOf(draft) !== numbersOf(saved);
  const isChanged =
    isTyped ||
    points.some((point) => {
      const was = saved.points.find(({ landmarkId }) => landmarkId === point.landmarkId);
      return was && isElsewhere(was, placeNow(point));
    });
  const rises = Boolean(isFresh && preview?.rises);
  const start: Start =
    chosenStart && !(rises && chosenStart === 'now') ? chosenStart : rises ? 'midnight' : 'now';
  const named = whole && {
    ...whole,
    points: points.map((point, at) => ({ ...point, ...placeNow(point), ...whole.points[at] })),
  };
  const changes = named && aleppoChanges(inForce ?? undefined, named as Parameters<typeof aleppoChanges>[1]);

  const undo = () => {
    setAsking(false);
    setStart(undefined);
    forgetFailure();
  };
  const announce = async () => {
    if (!whole) return;
    const body = { ...whole, start, basedOn: kept ? kept.basedOn : latest };
    await send(
      body,
      (options) => approveAleppoTable({ body, ...options }),
      async ({ table, changedMeanwhile }) => {
        say(
          start === 'now' ? (
            <Text id="aleppoAnnouncedNow" />
          ) : (
            <Text id="aleppoAnnouncedLater" values={{ when: momentOf(table.startsAt) }} />
          ),
        );
        await onApproved();
        undo();
        // What was typed while this was on its way is the next change.
        setDraft((now) => (now === kept ? undefined : now && { ...now, basedOn: table.id }));
        setOther(changedMeanwhile ? table.id : undefined);
      },
    );
  };
  const before = other && history[history.findIndex(({ id }) => id === other) + 1];
  const next = waiting[0];
  const problem = (of: Failure) => {
    const why = whyNot(of);
    return why && <Notice kind="error">{<Text id={why} />}</Notice>;
  };

  return (
    <>
      {!newest && (
        <Notice kind="information">
          <Text id="noAleppoPrices" />
        </Notice>
      )}
      {next && (
        <Notice kind="information">
          <Text id="aleppoWaits" values={{ when: momentOf((newest ?? next).startsAt) }} />
        </Notice>
      )}
      {before && (
        <Notice kind="warning">
          <Text id="aleppoChangedMeanwhile" values={{ name: before.madeBy.name }} />
        </Notice>
      )}
      <div className="two-cards">
        <div className="card-column">
          <section className="card roomy road-prices" aria-labelledby="prices-of-points">
            <h2 id="prices-of-points">
              <Text id="pricesOfPoints" />
            </h2>
            <p className="road-row head">
              <span className="quiet">
                <Text id="pricesOfPointsWhat" />
              </span>
              {VEHICLES.map((car) => (
                <b key={car}>
                  <Text id={CARS[car]} />
                </b>
              ))}
            </p>
            {points.map((point) => (
              <PointRow
                key={point.landmarkId}
                point={point}
                onType={(car, typed) => type(point, car, typed)}
                onLook={(car) => setShown({ landmarkId: point.landmarkId, car })}
                onRemove={() => change({ points: points.filter((one) => one !== point) })}
              />
            ))}
            {isAdding ? (
              <AddPoint
                taken={points}
                onEnded={onEnded}
                onClose={() => setAdding(false)}
                onAdd={({ id, name, longitude, latitude }) => {
                  const added = { landmarkId: id, name, longitude, latitude, taxi: '', private: '' };
                  change({ points: [...points, added] });
                  setAdding(false);
                }}
              />
            ) : (
              <button type="button" className="small-button plain" onClick={() => setAdding(true)}>
                <Text id="addPoint" />
              </button>
            )}
          </section>
          <section className="card roomy" aria-labelledby="to-the-door">
            <h2 id="to-the-door">
              <Text id="toTheDoor" />
            </h2>
            <NumberLine
              label="furtherKm"
              below={<Text id="inSyrianPounds" />}
              value={furtherKm}
              isWrong={furtherKm !== '' && minorOf(furtherKm) === undefined}
              wrong={<Text id="writeFurther" />}
              onChange={(typed) => change({ furtherKm: amountOnly(typed) })}
            />
            <NumberLine
              label="aleppoPenalty"
              below={<PenaltyWhat />}
              value={penalty}
              isWrong={penalty !== '' && !isCash(penalty)}
              wrong={<Text id="endsWithZero" />}
              onChange={(typed) => change({ penalty: digitsOf(typed, 6) })}
            />
          </section>
        </div>
        <div className="card-column">
          <section className="card roomy" aria-label={textOf('example')}>
            <h2>
              <Text id="example" />
            </h2>
            <PointsMap points={points} chosen={points[examplePoint]} />
            <fieldset className="chips wrapping" aria-label={textOf('example')}>
              {EXAMPLES.map(({ id, metres }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={furtherMetres === metres}
                  onClick={() => setFurther(metres)}
                >
                  <Text id={id} />
                </button>
              ))}
            </fieldset>
            {whole && preview ? (
              <div className="road-example" aria-busy={!isFresh}>
                <p className="pair">
                  <span>
                    {whatOf({ point: nameOf(points[examplePoint]), part: shown.car } as AleppoChange)}
                  </span>
                  <b>
                    {digits(preview.example.pointPrice)} {CURRENCY}
                  </b>
                </p>
                <p className="pair">
                  <span>
                    {furtherMetres > 0 ? (
                      <Text id="furtherTimes" values={{ price: furtherKm }} />
                    ) : (
                      <Text id="nearerThanPoint" />
                    )}
                  </span>
                  <b>
                    {furtherMetres > 0 ? (
                      <>
                        <bdi dir="ltr">+{digits(preview.example.furtherPrice)}</bdi> {CURRENCY}
                      </>
                    ) : (
                      <Text id="notLess" />
                    )}
                  </b>
                </p>
                <p className="pair total">
                  <span>
                    <Text id="customerPays" />
                  </span>
                  <b>
                    <Rolling>{digits(preview.example.price)}</Rolling> {CURRENCY}
                  </b>
                </p>
              </div>
            ) : (
              !whole && (
                <p className="quiet">
                  <Text id="exampleAfterPrices" />
                </p>
              )
            )}
            {notWorkedOut &&
              (problem(notWorkedOut) ?? <NotWorkedOut failure={notWorkedOut} onRetry={workOutAgain} />)}
          </section>
          {person.permissions.includes('changeAreas') && (
            <button type="button" className="card card-link" onClick={() => goTo('/borders?show=aleppo')}>
              <Icon name="zone" />
              <span>
                <b>
                  <Text id="aleppo" />
                </b>{' '}
                <small className="quiet">
                  <Text id="beyondBorder" />
                </small>
              </span>
              <Icon name="forward" />
            </button>
          )}
          <History
            title="announcedBefore"
            none="nothingAnnounced"
            versions={history}
            what={(version, at) => {
              const old = history[at + 1];
              if (!old) return version.number === 1 ? <Text id="firstAleppo" /> : null;
              const all = aleppoChanges(old, version);
              return all.length ? (
                <ul className="changes">
                  {all.map((one) => (
                    <li key={keyOf(one)}>
                      <ChangeWords change={one} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Text id="samePrices" />
              );
            }}
          />
        </div>
      </div>
      {isChanged && (
        <section className="save-bar" aria-label={textOf('notAnnounced')}>
          <b role="status">
            <Text
              id={
                online
                  ? whole
                    ? 'notAnnounced'
                    : hasWrong(draft)
                      ? 'repairPrices'
                      : 'completePrices'
                  : 'offlineNotAnnounced'
              }
            />
          </b>
          {/* A point that was moved is put back on its own page. */}
          {isTyped && (
            <button
              type="button"
              className="save-undo"
              disabled={isBusy}
              onClick={() => {
                setDraft(undefined);
                setAdding(false);
                undo();
              }}
            >
              <Text id="undo" />
            </button>
          )}
          {whole && online && (
            <button type="button" className="save" onClick={() => setAsking(true)}>
              <Text id="reviewAndAnnounce" />
            </button>
          )}
        </section>
      )}
      <Sheet
        isOpen={isAsking && Boolean(whole)}
        title={<Text id="allThatChanges" />}
        onClose={() => {
          setAsking(false);
          forgetFailure();
        }}
      >
        {isAsking && whole && (
          <>
            <p>
              <Text id="announcedToday" />
            </p>
            <ul className="road-changes">
              {changes?.map((one) => (
                <li key={keyOf(one)}>
                  <ChangeOf change={one} />
                </li>
              ))}
            </ul>
            {preview?.largeChanges.map(({ landmarkId, amount, old, new: now }) => (
              <Notice key={`${landmarkId} ${amount}`} kind="warning">
                <Text
                  id="largeAleppoChange"
                  values={{
                    what: whatOf({
                      ...{ part: amount, old, now },
                      point: nameOf(points.find((one) => one.landmarkId === landmarkId)),
                    } as AleppoChange),
                    ...{ old: digits(old), new: digits(now) },
                  }}
                />
              </Notice>
            ))}
            <StartChoice
              start={start}
              onChoose={setStart}
              rises={rises}
              starts={preview?.starts}
              waiting={waiting}
            />
            {rises &&
              changes?.some(
                ({ part, old, now }) => part === 'place' || old === undefined || now === undefined,
              ) && (
                <p className="quiet">
                  <Text id="mayBeDearer" />
                </p>
              )}
            {failure && (problem(failure) ?? <NotApproved failure={failure} />)}
            {notWorkedOut &&
              (problem(notWorkedOut) ?? <NotWorkedOut failure={notWorkedOut} onRetry={workOutAgain} />)}
            <Button
              busy={isBusy}
              offline={!online}
              missing={isFresh ? undefined : <Text id={notWorkedOut ? 'notWorkedOutYet' : 'workingOut'} />}
              onPress={announce}
            >
              <Text id="announcePrices" />
            </Button>
          </>
        )}
      </Sheet>
      {toast}
    </>
  );
}

/** What of a draft counts as a change: a name or a distance that is newer does not. */
const numbersOf = ({ points, furtherKm, penalty }: AleppoDraft) =>
  JSON.stringify([
    points.map(({ landmarkId, ...one }) => [landmarkId, one.taxi, one.private]),
    furtherKm,
    penalty,
  ]);
const nameOf = (point: DraftPoint | undefined) => point && { id: point.landmarkId, name: point.name };

/** A place and a price of the same point are two changes. */
const keyOf = (change: AleppoChange) => `${change.point?.id} ${change.part}`;

const ChangeOf = ({ change }: { change: AleppoChange }) => {
  const { part, old, now } = change;
  return (
    <>
      <span>{whatOf(change)}</span>
      {old !== undefined ? (
        <s title={textOf('before')}>{digits(old)}</s>
      ) : (
        part !== 'place' && (
          <small className="quiet">
            <Text id="isNew" />
          </small>
        )
      )}
      <b>
        {now !== undefined ? (
          <>
            {digits(now)} {CURRENCY}
          </>
        ) : (
          <Text id={part === 'place' ? 'wasMoved' : 'isGone'} />
        )}
      </b>
    </>
  );
};
/** The same in one sentence, for the history and the log. */
export const ChangeWords = ({ change }: { change: AleppoChange }): ReactNode => {
  const { part, old, now } = change;
  if (part === 'place') return `${whatOf(change)}: ${textOf('wasMoved')}`;
  if (now === undefined)
    return (
      <>
        {whatOf(change)}: <Text id="wasRemoved" />
        {old !== undefined && `، ${textOf('before')} ${digits(old)}`}
      </>
    );
  return (
    <>
      {whatOf(change)}{' '}
      {old === undefined ? (
        digits(now)
      ) : (
        <Text id="insteadOf" values={{ new: digits(now), old: digits(old) }} />
      )}
    </>
  );
};

type RowProps = {
  point: DraftPoint;
  onType: (car: Vehicle, typed: string) => void;
  onLook: (car: Vehicle) => void;
  onRemove: () => void;
};
function PointRow({ point, onType, onLook, onRemove }: RowProps) {
  const { name, metres } = point;
  const isWrong = (car: Vehicle) => point[car] !== '' && !isCash(point[car]);
  const wrong = `wrong-${point.landmarkId}`;
  return (
    <div className="road-row">
      <span>
        <b>{name}</b>
        {metres !== undefined && (
          <small className="quiet">
            <Text id="inKilometres" values={{ km: Math.round(metres / 100) / 10 }} />
          </small>
        )}
        <button
          type="button"
          className="quiet-link"
          aria-label={textOf('removePoint', { name })}
          onClick={onRemove}
        >
          <Text id="remove" />
        </button>
      </span>
      {VEHICLES.map((car) => (
        <input
          key={car}
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          aria-label={textOf('pointAndCar', { point: name, car: textOf(CARS[car]) })}
          aria-invalid={isWrong(car)}
          aria-describedby={wrong}
          value={point[car]}
          onFocus={() => onLook(car)}
          onChange={(event) => onType(car, event.target.value)}
        />
      ))}
      {/* Always there, because a screen reader announces only what changes inside it. */}
      <p id={wrong} className="wrong" aria-live="polite">
        {VEHICLES.some(isWrong) && <Text id="endsWithZero" />}
      </p>
    </div>
  );
}

type NumberLineProps = {
  label: TextId;
  below: ReactNode;
  value: string;
  isWrong: boolean;
  wrong?: ReactNode;
  onChange: (typed: string) => void;
};
const NumberLine = ({ label, below, value, isWrong, wrong, onChange }: NumberLineProps) => (
  <div className="number-line">
    <label htmlFor={label}>
      <Text id={label} /> <small className="below">{below}</small>
    </label>
    <input
      id={label}
      dir="ltr"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      aria-invalid={isWrong}
      aria-describedby={`${label}-wrong`}
      onChange={(event) => onChange(event.target.value)}
    />
    <p id={`${label}-wrong`} className="wrong" aria-live="polite">
      {isWrong && wrong}
    </p>
  </div>
);

/** What a cancellation costs inside Azaz, to compare. Only where every period and car have the same. */
function PenaltyWhat() {
  const [now, setNow] = useState<number>();
  useEffect(() => {
    ask((signal) => readTariffs({ signal })).then((answer) => {
      if (hasFailed(answer)) return;
      const all = (answer.inForce?.periods ?? []).flatMap(({ rates }) =>
        VEHICLES.map((car) => rates[car].opening),
      );
      if (new Set(all).size === 1) setNow(all[0]);
    });
  }, []);
  return now === undefined ? (
    <Text id="aleppoPenaltyWhat" />
  ) : (
    <Text id="aleppoPenaltyNow" values={{ amount: digits(now) }} />
  );
}

/** Every point of the table, and a pin on the one of the example. */
function PointsMap({ points, chosen }: { points: DraftPoint[]; chosen: DraftPoint | undefined }) {
  const names = useMemo(
    () =>
      points.map(({ landmarkId, name, longitude, latitude }) => ({
        ...{ id: landmarkId, name, longitude, latitude },
        type: 'landmark',
      })),
    [points],
  );
  return (
    <div className="road-map">
      <CityMap view={names.length > 1 ? names : ALEPPO} names={names} chosen={chosen} />
    </div>
  );
}

/** So many names stand below the field. Whoever wants another one types it. */
const MOST_NAMES = 12;
/** ا for أ, إ and آ, ه for ة, so that nobody has to type a name as it is written. */
const plain = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/[\u064b-\u0655]/g, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();

type AddPointProps = {
  taken: DraftPoint[];
  onAdd: (place: Landmark) => void;
  onClose: () => void;
  onEnded: () => void;
};
function AddPoint({ taken, onAdd, onClose, onEnded }: AddPointProps) {
  const read = useCallback((signal: AbortSignal) => readLandmarks({ signal }), []);
  const { data, failure, again } = useLastAnswer(read, onEnded);
  const [typed, setTyped] = useState('');
  const online = useOnline();
  const all = (data?.aleppo ?? []).filter(({ id }) => !taken.some(({ landmarkId }) => landmarkId === id));
  const found = all.filter(({ name, nicknames }) =>
    [name, ...nicknames].some((one) => plain(one).includes(plain(typed.trim()))),
  );
  return (
    <div className="fields">
      {data && all.length > 0 && (
        <div className="text-line">
          <label htmlFor="point-name">
            <Text id="chooseFromAleppo" />
          </label>
          <input
            id="point-name"
            value={typed}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
          />
          {found.length > MOST_NAMES && (
            <small>
              <Text id="morePlaces" />
            </small>
          )}
        </div>
      )}
      {data && all.length === 0 && (
        <p>
          <Text id="noAleppoPlaces" />
        </p>
      )}
      {data && all.length > 0 && found.length === 0 && (
        <p role="status">
          <Text id="noSuchAleppoPlace" />
        </p>
      )}
      {failure && <NotWorkedOut failure={failure} onRetry={again} />}
      {!data && !failure && online && <LoadingCards />}
      {found.length > 0 && (
        <div className="chips wrapping">
          {found.slice(0, MOST_NAMES).map((place) => (
            <button key={place.id} type="button" onClick={() => onAdd(place)}>
              {place.name}
            </button>
          ))}
        </div>
      )}
      <button type="button" className="quiet-link" onClick={onClose}>
        <Text id="cancel" />
      </button>
    </div>
  );
}
