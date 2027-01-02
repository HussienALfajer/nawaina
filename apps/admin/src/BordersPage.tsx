import {
  approveCityArea,
  type CityAreaPreview,
  type CityAreas,
  type NewCityArea,
  previewCityArea,
  readCityAreas,
  reviewLandmarks,
} from '@nawaina/api-client';
import { Button, digits, Notice, useOnline } from '@nawaina/web';
import { CityMap, type NamedPoint, type Point } from '@nawaina/web/map';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAddress } from './address.ts';
import { useKept } from './kept.ts';
import type { PageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import { ask, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { usePreview } from './use-preview.ts';
import { useSend } from './use-send.ts';
import { History, momentOf, NotApproved, NotWorkedOut, type Start, StartChoice } from './versions.tsx';

type Kind = NewCityArea['kind'];
const KINDS = ['cityBorder', 'serviceArea', 'aleppo'] as const satisfies Kind[];

/** Where the first line of each kind begins, around the middle of its city. It counts for nothing until approved. */
const MIDDLE: Point = { longitude: 37.045, latitude: 36.587 };
const ALEPPO: Point = { longitude: 37.14, latitude: 36.215 };
const HALF: Record<Kind, [number, number]> = {
  ...{ cityBorder: [0.022, 0.016], serviceArea: [0.07, 0.05] },
  aleppo: [0.12, 0.075],
};
const firstLine = (kind: Kind): Point[] => {
  const [x, y] = HALF[kind];
  const middle = kind === 'aleppo' ? ALEPPO : MIDDLE;
  return (
    [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ] as const
  ).map(([east, north]) => ({ longitude: middle.longitude + east, latitude: middle.latitude + north }));
};

export function BordersPage({ onEnded }: PageProps) {
  const send = useCallback((signal: AbortSignal) => readCityAreas({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<CityAreas>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Borders areas={data} onApproved={again} onEnded={onEnded} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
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
  const { searchParams } = useAddress();
  const [kind, setKind] = useState<Kind>(
    searchParams.get('show') === 'aleppo' ? 'aleppo' : hasService ? 'cityBorder' : 'serviceArea',
  );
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
  // «حدود حلب» lies far away from the other two, and is no part of them.
  const others = areas[kind === 'serviceArea' ? 'cityBorder' : 'serviceArea'];
  const around = (others.waiting.at(-1) ?? others.inForce)?.points;

  const {
    preview,
    isFresh,
    failure: notLookedAt,
    again: lookAgain,
  } = usePreview(
    isChanged ? { kind, points } : undefined,
    (body) => (signal) => previewCityArea({ body, signal }).then(withKind(body.kind)),
    onEnded,
  );
  // What was wrong with the other line says nothing about this one.
  const about = preview?.kind === kind && !notLookedAt ? preview : undefined;
  const problem = isChanged ? about?.problem : undefined;
  const rises = Boolean(isFresh && about?.rises);
  // What waits would end this line too, so whoever corrects it chooses the same start.
  const isRefusedNow = failure?.problem?.reason === 'rises_now';
  const hasChoice = rises || waiting.length > 0 || isRefusedNow || chosenStart !== undefined;
  const start: Start =
    chosenStart && !(rises && chosenStart === 'now') ? chosenStart : rises ? 'midnight' : 'now';

  const change = (next: Point[]) => {
    setDrafts({ ...drafts, [kind]: { points: next, basedOn: draft ? draft.basedOn : latest } });
    setAsking(false);
    forgetFailure();
  };
  const undo = () => {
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
  /** The one that is taken away next. It looks different on the map. */
  const selected = last !== undefined && last < points.length ? last : points.length - 1;
  const removeCorner = () => {
    change(points.filter((_, at) => at !== selected));
    setLast(undefined);
  };
  const pulled = (next: Point[]) => {
    setLast(next.findIndex((point, at) => point !== points[at]));
    change(next);
  };
  const approve = async () => {
    const body = { kind, points, start, basedOn: draft ? draft.basedOn : latest };
    await send(
      body,
      (options) => approveCityArea({ body, ...options }),
      async ({ area, changedMeanwhile }) => {
        say(<Text id={start === 'now' ? 'approvedNow' : 'approvedLater'} />);
        await onApproved();
        undo();
        // What was pulled while this was on its way is the next change.
        setDrafts((now) => {
          const next = now[kind];
          return { ...now, [kind]: next === draft ? undefined : next && { ...next, basedOn: area.id } };
        });
        setOther(changedMeanwhile ? area.id : undefined);
      },
    );
  };

  const ours = areas.history.filter((one) => one.kind === kind);
  const before = other && ours[ours.findIndex(({ id }) => id === other) + 1];
  const { example } = about ?? {};
  const undoing = isChanged && draft && !isBusy && (
    <Button
      kind="quiet"
      onPress={() => {
        setDrafts({ ...drafts, [kind]: undefined });
        undo();
      }}
    >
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
      <fieldset className="chips wrapping" aria-label={textOf('whichBorder')}>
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
      {!newest && !draft && (
        <Notice kind="information">
          <Text id="ourProposal" />
        </Notice>
      )}
      <CityMap
        view={saved}
        names={names}
        zone={points}
        onZone={pulled}
        corner={selected}
        onCorner={setLast}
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
          <Text
            id={
              problem.kind === 'crosses'
                ? 'lineCrosses'
                : problem.kind === 'touches'
                  ? 'aleppoTouches'
                  : around
                    ? 'lineLeaves'
                    : 'serviceMissing'
            }
          />
        </Notice>
      )}
      {notLookedAt && <NotWorkedOut failure={notLookedAt} onRetry={lookAgain} />}
      {isAsking && isChanged && !problem ? (
        <section className="card roomy">
          {kind !== 'cityBorder' ? (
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
                  {example.old === null || (example.old === example.new && !rises) ? (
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
          {hasChoice && (
            <StartChoice
              start={start}
              onChoose={setStart}
              rises={rises}
              starts={about?.starts}
              waiting={waiting}
            />
          )}
          {failure && <NotApproved failure={failure} />}
          <Button
            busy={isBusy}
            offline={!online}
            missing={isFresh ? undefined : <Text id="workingOut" />}
            onPress={approve}
          >
            <Text id={start === 'now' ? 'approveBorder' : 'approveLater'} />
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

/** The names of the city, also those that wait for an answer: a line is hard to place without them. */
function useNames() {
  const [names, setNames] = useState<NamedPoint[]>();
  useEffect(() => {
    ask((signal) => reviewLandmarks({ signal })).then((answer) => {
      if (!hasFailed(answer)) setNames(answer.landmarks.filter(({ state }) => state !== 'hidden'));
    });
  }, []);
  return names;
}

/** Which line an answer is about. */
const withKind =
  (kind: Kind) =>
  <Answer extends { data?: object | undefined }>({ data, ...rest }: Answer) => ({
    ...rest,
    ...(data && { data: { ...(data as CityAreaPreview), kind } }),
  });

const longestSide = (points: Point[]): number => {
  // A degree of longitude is shorter here than one of latitude.
  const narrow = Math.cos((MIDDLE.latitude * Math.PI) / 180);
  const lengths = points.map(({ longitude, latitude }, at) => {
    const next = points[(at + 1) % points.length] as Point;
    return Math.hypot((next.longitude - longitude) * narrow, next.latitude - latitude);
  });
  return lengths.indexOf(Math.max(...lengths));
};
