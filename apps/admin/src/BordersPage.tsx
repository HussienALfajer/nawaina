import {
  approveCityArea,
  type CityAreaPreview,
  type CityAreas,
  type NewCityArea,
  previewCityArea,
  readCityAreas,
  readLandmarks,
} from '@nawaina/api-client';
import { Button, digits, Notice, useOnline } from '@nawaina/web';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CityMap, type NamedPoint, type Point } from './CityMap.tsx';
import { useKept } from './kept.ts';
import type { PageProps } from './pages.ts';
import { LoadingCards, NotOpened, OfflineBar, useToast } from './parts.tsx';
import { ask, type Failure, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';
import { History, momentOf, NotApproved, type Start, StartChoice } from './versions.tsx';

type Kind = NewCityArea['kind'];
const KINDS = ['cityBorder', 'serviceArea'] as const satisfies Kind[];

/** Where the first line of each kind begins, around the middle of Azaz. It counts for nothing until approved. */
const MIDDLE: Point = { longitude: 37.045, latitude: 36.587 };
const HALF: Record<Kind, [number, number]> = { cityBorder: [0.022, 0.016], serviceArea: [0.07, 0.05] };
const firstLine = (kind: Kind): Point[] => {
  const [x, y] = HALF[kind];
  return (
    [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ] as const
  ).map(([east, north]) => ({ longitude: MIDDLE.longitude + east, latitude: MIDDLE.latitude + north }));
};

export function BordersPage({ onEnded }: PageProps) {
  const send = useCallback((signal: AbortSignal) => readCityAreas({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<CityAreas>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : data ? (
        <Borders areas={data} onApproved={again} onEnded={onEnded} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

type Draft = { points: Point[]; basedOn: string | null };
type BordersProps = PageProps & { areas: CityAreas; onApproved: () => Promise<void> };

function Borders({ areas, onApproved, onEnded }: BordersProps) {
  const hasService = Boolean(areas.serviceArea.inForce ?? areas.serviceArea.waiting[0]);
  const [kind, setKind] = useState<Kind>(hasService ? 'cityBorder' : 'serviceArea');
  const [drafts, setDrafts] = useKept<Partial<Record<Kind, Draft>>>('borders', {});
  const [isAsking, setAsking] = useState(false);
  const [chosenStart, setStart] = useState<Start>();
  const [last, setLast] = useState<number>();
  const [other, setOther] = useState<string>();
  const online = useOnline();
  const { say, toast } = useToast();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);

  const { inForce, waiting, latest } = areas[kind];
  const newest = waiting.at(-1) ?? inForce;
  const saved = useMemo(() => newest?.points ?? firstLine(kind), [newest, kind]);
  const draft = drafts[kind];
  const points = draft?.points ?? saved;
  // The first line is a proposal of ours, which nobody has approved yet.
  const isChanged = !newest || JSON.stringify(points) !== JSON.stringify(saved);
  const names = useNames();
  const others = areas[kind === 'cityBorder' ? 'serviceArea' : 'cityBorder'];
  const around = (others.waiting.at(-1) ?? others.inForce)?.points;

  const {
    preview,
    isFresh,
    failure: notLookedAt,
  } = usePreview(isChanged ? { kind, points } : undefined, onEnded);
  const problem = isChanged ? preview?.problem : undefined;
  const rises = Boolean(isFresh && preview?.rises);
  const start: Start = rises ? (chosenStart === 'sunday' ? 'sunday' : 'midnight') : 'now';

  const change = (next: Point[]) => {
    setDrafts({ ...drafts, [kind]: { points: next, basedOn: draft ? draft.basedOn : latest } });
    setAsking(false);
    forgetFailure();
  };
  const undo = () => {
    setDrafts({ ...drafts, [kind]: undefined });
    setAsking(false);
    setStart(undefined);
    setLast(undefined);
    forgetFailure();
  };
  const addCorner = () => {
    const at = longestSide(points);
    const [from, to] = [points[at] as Point, points[(at + 1) % points.length] as Point];
    const between = {
      longitude: (from.longitude + to.longitude) / 2,
      latitude: (from.latitude + to.latitude) / 2,
    };
    change([...points.slice(0, at + 1), between, ...points.slice(at + 1)]);
    setLast(at + 1);
  };
  const removeCorner = () => {
    const gone = last !== undefined && last < points.length ? last : points.length - 1;
    change(points.filter((_, at) => at !== gone));
    setLast(undefined);
  };
  const pulled = (next: Point[]) => {
    setLast(next.findIndex((point, at) => point !== points[at]));
    change(next);
  };
  const approve = async () => {
    const body = { kind, points, start, basedOn: draft ? draft.basedOn : latest };
    const answer = await send(body, (options) => approveCityArea({ body, ...options }));
    if (!answer) return;
    say(<Text id={start === 'now' ? 'approvedNow' : 'approvedLater'} />);
    await onApproved();
    undo();
    setOther(answer.changedMeanwhile ? answer.area.id : undefined);
  };

  const ours = areas.history.filter((one) => one.kind === kind);
  const before = other && ours[ours.findIndex(({ id }) => id === other) + 1];
  const { example } = preview ?? {};
  const undoing = isChanged && draft && !isBusy && (
    <Button kind="quiet" onPress={undo}>
      <Text id="undo" />
    </Button>
  );

  return (
    <>
      {!hasService && (
        <Notice kind="information">
          <Text id="serviceFirst" />
        </Notice>
      )}
      {newest && newest !== inForce && (
        <Notice kind="information">
          <Text id="borderWaits" values={{ when: momentOf(newest.startsAt) }} />
        </Notice>
      )}
      {before && (
        <Notice kind="warning">
          <Text id="borderChangedMeanwhile" values={{ name: before.madeBy.name }} />
        </Notice>
      )}
      <fieldset className="chips" aria-label={textOf('whichBorder')}>
        {KINDS.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={kind === one}
            onClick={() => {
              setKind(one);
              setAsking(false);
              setLast(undefined);
              forgetFailure();
            }}
          >
            <Text id={one} />
          </button>
        ))}
      </fieldset>
      <p className="quiet">
        <Text id={`${kind}What`} /> <Text id="pullTheCorners" />
      </p>
      <CityMap
        view={saved}
        names={names}
        zone={points}
        onZone={pulled}
        around={around}
        mistake={problem ? problem.at : undefined}
      />
      <div className="chips">
        <button type="button" onClick={addCorner}>
          <Text id="addCorner" />
        </button>
        <button type="button" disabled={points.length <= 3} onClick={removeCorner}>
          <Text id="removeCorner" />
        </button>
      </div>
      {problem && (
        <Notice kind="error">
          <Text id={problem.kind === 'crosses' ? 'lineCrosses' : around ? 'lineLeaves' : 'serviceMissing'} />
        </Notice>
      )}
      {notLookedAt && <NotApproved failure={notLookedAt} />}
      {isAsking && isChanged && !problem ? (
        <section className="card roomy">
          {kind === 'serviceArea' ? (
            <p>
              <Text id="outsideRefused" />
            </p>
          ) : (
            isFresh &&
            example && (
              <p className="pair">
                <span>
                  <Text id="exampleRide" values={{ from: example.from, to: example.to }} />
                </span>
                <b>
                  {example.old === null ? (
                    <Text id="ridePrice" values={{ new: digits(example.new) }} />
                  ) : (
                    <Text id="rideChange" values={{ old: digits(example.old), new: digits(example.new) }} />
                  )}
                </b>
              </p>
            )
          )}
          <p>
            <Text id="onlyNewOrdersShort" />
          </p>
          {rises && <StartChoice start={start} onChoose={setStart} rises />}
          {failure && <NotApproved failure={failure} />}
          <Button
            busy={isBusy}
            offline={!online}
            missing={isFresh ? undefined : <Text id="workingOut" />}
            onPress={approve}
          >
            <Text id={rises ? 'approveLater' : 'approveBorder'} />
          </Button>
          {undoing}
        </section>
      ) : (
        <div className="actions">
          <Button
            missing={
              problem ? <Text id="repairLine" /> : isChanged ? undefined : <Text id="nothingChanged" />
            }
            onPress={() => setAsking(true)}
          >
            <Text id="review" />
          </Button>
          {undoing}
        </div>
      )}
      <History
        versions={areas.history}
        what={({ kind: of }) => <Text id="newLine" values={{ kind: textOf(of) }} />}
      />
      {toast}
    </>
  );
}

/** The places that customers see, so that the line is easy to place. The page works without them. */
function useNames() {
  const [names, setNames] = useState<NamedPoint[]>();
  useEffect(() => {
    ask((signal) => readLandmarks({ signal })).then((answer) => {
      if (!hasFailed(answer)) setNames(answer.landmarks);
    });
  }, []);
  return names;
}

const longestSide = (points: Point[]): number => {
  // A degree of longitude is shorter here than one of latitude.
  const narrow = Math.cos((MIDDLE.latitude * Math.PI) / 180);
  const lengths = points.map(({ longitude, latitude }, at) => {
    const next = points[(at + 1) % points.length] as Point;
    return Math.hypot((next.longitude - longitude) * narrow, next.latitude - latitude);
  });
  return lengths.indexOf(Math.max(...lengths));
};

/** Asks the server whether the line can be used and what it changes, once it stands still for a moment. */
function usePreview(line: { kind: Kind; points: Point[] } | undefined, onEnded: () => void) {
  const [state, setState] = useState<{ about: string; preview?: CityAreaPreview; failure?: Failure }>();
  const online = useOnline();
  const about = JSON.stringify(line);
  useEffect(() => {
    if (!about || !online) return;
    let isOld = false;
    const timer = setTimeout(async () => {
      const body = JSON.parse(about) as { kind: Kind; points: Point[] };
      const answer = await ask((signal) => previewCityArea({ body, signal }));
      if (isOld) return;
      if (!hasFailed(answer)) setState({ about, preview: answer });
      else if (answer.problem?.code === 'signed_out') onEnded();
      else setState({ about, failure: answer });
    }, 250);
    return () => {
      isOld = true;
      clearTimeout(timer);
    };
  }, [about, online, onEnded]);
  // What was wrong with the other line says nothing about this one.
  const isOfThis = state && line && state.about.includes(`"kind":"${line.kind}"`);
  return {
    preview: isOfThis ? state.preview : undefined,
    failure: isOfThis ? state.failure : undefined,
    isFresh: Boolean(isOfThis && state.about === about && !state.failure),
  };
}
