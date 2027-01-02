import {
  approveTariff,
  previewTariff,
  readTariffs,
  type Tariff,
  type TariffPeriod,
  type TariffPreview,
  type Tariffs,
} from '@nawaina/api-client';
import { Button, CURRENCY, digits, Notice, Rolling, syrianDay, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { AleppoPrices } from './AleppoPrices.tsx';
import { goTo, useAddress } from './address.ts';
import { useKept } from './kept.ts';
import { NewPeriod } from './NewPeriod.tsx';
import type { PageProps, PersonalPageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import {
  AMOUNTS,
  type Amount,
  amountOnly,
  clockOf,
  DAY,
  type DraftPeriod,
  draftOf,
  firstDraft,
  isPayable,
  isWhole,
  periodsOf,
  VEHICLES,
  type Vehicle,
  withoutPeriod,
  withPeriod,
} from './prices-draft.ts';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { usePreview } from './use-preview.ts';
import { useSend } from './use-send.ts';
import { History, momentOf, NotApproved, NotWorkedOut, type Start, StartChoice } from './versions.tsx';

/** Inside Azaz by kilometre and minute, and to Aleppo by one published price. */
export function PricesPage(props: PersonalPageProps) {
  const { pathname, searchParams } = useAddress();
  const isToAleppo = searchParams.get('show') === 'aleppo';
  return (
    <>
      <fieldset className="chips" aria-label={textOf('whichPrices')}>
        <button type="button" aria-pressed={!isToAleppo} onClick={() => goTo(pathname, { instead: true })}>
          <Text id="insideAzaz" />
        </button>
        <button
          type="button"
          aria-pressed={isToAleppo}
          onClick={() => goTo(`${pathname}?show=aleppo`, { instead: true })}
        >
          <Text id="azazAndAleppo" />
        </button>
      </fieldset>
      {isToAleppo ? <AleppoPrices {...props} /> : <PricesInAzaz onEnded={props.onEnded} />}
    </>
  );
}

function PricesInAzaz({ onEnded }: PageProps) {
  const send = useCallback((signal: AbortSignal) => readTariffs({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<Tariffs>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Prices tariffs={data} onApproved={again} onEnded={onEnded} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

/** What is being changed, and which tariff the person saw when they began. */
type Draft = { periods: DraftPeriod[]; basedOn: string | null };
type PricesProps = PageProps & { tariffs: Tariffs; onApproved: () => Promise<void> };

function Prices({ tariffs, onApproved, onEnded }: PricesProps) {
  const { inForce, waiting, latest, history } = tariffs;
  // The one that will count in the end, so that a change goes on from what was approved last.
  const newest = waiting.at(-1) ?? inForce;
  const saved = useMemo(
    () => (newest ? draftOf(newest.periods) : firstDraft(textOf('day'), textOf('night'))),
    [newest],
  );
  const [draft, setDraft] = useKept<Draft | undefined>('prices', undefined);
  const periods = draft?.periods ?? saved;
  const isChanged = JSON.stringify(periods) !== JSON.stringify(saved);
  const [vehicle, setVehicle] = useState<Vehicle>('taxi');
  const [at, setAt] = useState(0);
  const [isAdding, setAdding] = useState(false);
  const [isAsking, setAsking] = useState(false);
  const [chosenStart, setStart] = useState<Start>();
  const [other, setOther] = useState<string>();
  const online = useOnline();
  const { say, toast } = useToast();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const period = periods[at] ?? (periods[0] as DraftPeriod);
  const typed = period.rates[vehicle];

  const change = (next: DraftPeriod[]) => {
    setDraft({ periods: next, basedOn: draft?.basedOn ?? latest });
    setAsking(false);
    forgetFailure();
  };
  const type = (amount: Amount, value: string) =>
    change(
      periods.map((one) =>
        one === period
          ? { ...one, rates: { ...one.rates, [vehicle]: { ...typed, [amount]: amountOnly(value) } } }
          : one,
      ),
    );

  const whole = periodsOf(periods);
  // The rides of what is on the screen are worth seeing before the other prices are typed.
  const shown = useMemo(() => periodsOf(periods, typed), [periods, typed]);
  const {
    preview,
    isFresh,
    failure: notWorkedOut,
    again: workOutAgain,
  } = usePreview(shown && { periods: shown }, (body) => (signal) => previewTariff({ body, signal }), onEnded);
  const mine = { period: periods.indexOf(period), vehicleType: vehicle };
  const isMine = (one: { period: number; vehicleType: Vehicle }) =>
    one.period === mine.period && one.vehicleType === vehicle;
  const rises = Boolean(isFresh && preview?.rises);
  const start: Start =
    chosenStart && !(rises && chosenStart === 'now') ? chosenStart : rises ? 'midnight' : 'now';
  const isUnpayable = !isPayable(typed);
  const wrongElsewhere = periods.find(({ rates }) => VEHICLES.some((one) => !isPayable(rates[one])));
  const gaps = periods.flatMap((one) =>
    VEHICLES.filter((which) => !isWhole(one.rates[which])).map((which) => `${textOf(which)} ${one.name}`),
  );
  const missing =
    newest && !isChanged ? (
      <Text id="nothingChanged" />
    ) : wrongElsewhere ? (
      <Text id="repairMinimum" />
    ) : whole ? undefined : (
      <Text id="typeAllPrices" />
    );

  const undo = () => {
    setAsking(false);
    setStart(undefined);
    forgetFailure();
  };
  const approve = async () => {
    if (!whole) return;
    const body = { periods: whole, start, basedOn: draft ? draft.basedOn : latest };
    await send(
      body,
      (options) => approveTariff({ body, ...options }),
      async ({ tariff, changedMeanwhile }) => {
        say(<Text id={start === 'now' ? 'approvedNow' : 'approvedLater'} />);
        await onApproved();
        undo();
        // What was typed while this was on its way is the next change.
        setDraft((now) => (now === draft ? undefined : now && { ...now, basedOn: tariff.id }));
        setOther(changedMeanwhile ? tariff.id : undefined);
      },
    );
  };
  // Whoever approved just before ours. The history has it, once it has been read again.
  const before = other && history[history.findIndex(({ id }) => id === other) + 1];
  const next = waiting[0];

  return (
    <>
      {!newest && (
        <Notice kind="information">
          <Text id="noPrices" />
        </Notice>
      )}
      {next && (
        <Notice kind="information">
          <Text id="tariffWaits" values={{ when: momentOf((newest ?? next).startsAt) }} />
        </Notice>
      )}
      {before && (
        <Notice kind="warning">
          <Text id="changedMeanwhile" values={{ name: before.madeBy.name }} />
        </Notice>
      )}
      <fieldset className="chips" aria-label={textOf('vehicle')}>
        {VEHICLES.map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={vehicle === one}
            onClick={() => {
              setVehicle(one);
              setAsking(false);
            }}
          >
            <Text id={one} />
          </button>
        ))}
      </fieldset>
      <fieldset className="chips wrapping" aria-label={textOf('period')}>
        {periods.map((one, index) => (
          <button
            key={`${one.name} ${one.date} ${one.fromMinute}`}
            type="button"
            aria-pressed={one === period}
            onClick={() => {
              setAt(index);
              setAsking(false);
            }}
          >
            <Text id={one.date ? 'periodOnDate' : 'periodDaily'} values={wordsOf(one)} />
          </button>
        ))}
        <button type="button" aria-expanded={isAdding} onClick={() => setAdding(!isAdding)}>
          <Text id="newPeriod" />
        </button>
      </fieldset>
      {isAdding && (
        <NewPeriod
          draft={periods}
          onAdd={(added) => {
            const next = withPeriod(periods, { ...added, rates: (periods[0] as DraftPeriod).rates });
            change(next);
            setAt(
              Math.max(
                0,
                next.findIndex(
                  ({ name, date, fromMinute }) =>
                    name === added.name && date === added.date && fromMinute === added.fromMinute,
                ),
              ),
            );
            setAdding(false);
          }}
        />
      )}
      <DayStrip periods={periods} on={period} />
      <div className="two-cards">
        <section className="card roomy" aria-label={textOf('prices')}>
          {AMOUNTS.map((amount) => (
            <PriceField
              key={amount}
              amount={amount}
              value={typed[amount]}
              onChange={(value) => type(amount, value)}
              isWrong={amount === 'minimum' && isUnpayable}
            />
          ))}
          {isUnpayable && (
            <Notice kind="error">
              <Text id="minimumOfNotes" />
            </Notice>
          )}
          {!whole && isWhole(typed) && gaps.length > 0 && (
            <p>
              <Text id="gaps" values={{ where: listOf(gaps) }} />
            </p>
          )}
          {!whole && isWhole(typed) && !isUnpayable && !wrongElsewhere && (
            <button
              type="button"
              className="small-button"
              onClick={() =>
                change(
                  periods.map((one) => ({
                    ...one,
                    rates: {
                      taxi: isWhole(one.rates.taxi) ? one.rates.taxi : typed,
                      private: isWhole(one.rates.private) ? one.rates.private : typed,
                    },
                  })),
                )
              }
            >
              <Text id="useForMissing" />
            </button>
          )}
          {periods.length > 1 && (period.date || periods.filter(({ date }) => !date).length > 1) && (
            <button
              type="button"
              className="quiet-link"
              onClick={() => {
                change(withoutPeriod(periods, period));
                setAt(0);
              }}
            >
              <Text id="removePeriod" />
            </button>
          )}
        </section>
        <section className="card roomy">
          <h2>
            <Text id="whatCustomerPays" />
          </h2>
          <ul className="rides" aria-busy={!isFresh}>
            {(['inside', 'village', 'short'] as const).map((ride) => {
              const found = shown && preview?.rides.find((one) => one.ride === ride && isMine(one));
              return (
                <li key={ride}>
                  <span>
                    <Text id={`ride_${ride}`} />
                  </span>
                  <b>
                    {found ? (
                      <>
                        {found.old !== null && found.old !== found.new && (
                          <>
                            <s title={textOf('before')}>{digits(found.old)}</s>{' '}
                          </>
                        )}
                        <Rolling>{digits(found.new)}</Rolling> {CURRENCY}
                      </>
                    ) : (
                      <span className="quiet">
                        <Text id={isUnpayable ? 'afterRepair' : 'afterPrices'} />
                      </span>
                    )}
                  </b>
                </li>
              );
            })}
          </ul>
          {notWorkedOut && <NotWorkedOut failure={notWorkedOut} onRetry={workOutAgain} />}
          {isChanged && shown && <Warnings changes={preview?.largeChanges.filter(isMine) ?? []} />}
          {isChanged && shown && preview?.cheaperOutside.some(isMine) && (
            <Notice kind="warning">
              <Text id="cheaperOutside" />
            </Notice>
          )}
          {isAsking && !missing ? (
            <>
              <Elsewhere preview={preview} periods={periods} isMine={isMine} />
              {whole && (
                <div>
                  <b>
                    <Text id="allThatChanges" />
                  </b>
                  <ul className="changes" aria-label={textOf('allThatChanges')}>
                    {changesOf(inForce?.periods ?? [], whole).map((change) => (
                      <li key={change}>{change}</li>
                    ))}
                  </ul>
                </div>
              )}
              <p>
                <Text id="onlyNewOrders" />
              </p>
              <StartChoice
                start={start}
                onChoose={setStart}
                rises={rises}
                starts={preview?.starts}
                waiting={waiting}
              />
              {failure && <NotApproved failure={failure} />}
              <Button
                busy={isBusy}
                offline={!online}
                missing={isFresh ? undefined : <Text id="workingOut" />}
                onPress={approve}
              >
                <Text id={start === 'now' ? 'approveNow' : 'approveLater'} />
              </Button>
            </>
          ) : (
            <Button missing={missing} onPress={() => setAsking(true)}>
              <Text id="review" />
            </Button>
          )}
          {isChanged && !isBusy && (
            <Button
              kind="quiet"
              onPress={() => {
                setDraft(undefined);
                undo();
              }}
            >
              <Text id="undo" />
            </Button>
          )}
        </section>
      </div>
      <History
        versions={history}
        what={(version, index) => <Changes now={version} old={history[index + 1]} />}
      />
      {toast}
    </>
  );
}

const wordsOf = ({ name, date, fromMinute, toMinute }: Omit<DraftPeriod, 'rates'>) => ({
  name,
  date: date && syrianDay(new Date(`${date}T12:00:00Z`)),
  from: clockOf(fromMinute),
  to: clockOf(toMinute),
});

type PriceFieldProps = { amount: Amount; value: string; onChange: (value: string) => void; isWrong: boolean };
const PriceField = ({ amount, value, onChange, isWrong }: PriceFieldProps) => (
  <label className="number-line">
    <span>
      <Text id={amount} /> <small>{CURRENCY}</small>
    </span>
    <input
      dir="ltr"
      inputMode="decimal"
      autoComplete="off"
      value={value}
      aria-invalid={isWrong}
      onChange={(event) => onChange(event.target.value)}
    />
  </label>
);

/** Which prices are valid at which hour, on an ordinary day or on the one that is chosen. */
function DayStrip({ periods, on }: { periods: DraftPeriod[]; on: DraftPeriod }) {
  const parts = (one: DraftPeriod): [number, number][] =>
    one.fromMinute < one.toMinute
      ? [[one.fromMinute, one.toMinute]]
      : [
          [0, one.toMinute],
          [one.fromMinute, DAY],
        ];
  const special = periods.filter(({ date }) => date !== null && date === on.date);
  const cuts = special.flatMap(parts);
  const bands = [...special, ...periods.filter(({ date }) => date === null)].flatMap((one) =>
    (one.date
      ? parts(one)
      : cuts.reduce(
          (left, [from, to]) =>
            left.flatMap(([a, b]): [number, number][] => [
              [a, Math.min(b, from)],
              [Math.max(a, to), b],
            ]),
          parts(one),
        )
    )
      .filter(([from, to]) => from < to)
      .map(([from, to]) => ({ one, from, to })),
  );
  return (
    // The buttons above say the same in words.
    <div className="day-strip" aria-hidden="true">
      <div dir="ltr">
        {bands
          .sort((a, b) => a.from - b.from)
          .map(({ one, from, to }) => (
            <span
              key={from}
              data-kind={one.date ? 'special' : one.fromMinute > one.toMinute ? 'night' : 'day'}
              data-on={one === on}
              style={{ flexGrow: to - from }}
            >
              {to - from >= 90 && one.name}
            </span>
          ))}
      </div>
      <p dir="ltr">
        {[0, 360, 720, 1080, 1440].map((minute) => (
          <span key={minute}>{clockOf(minute)}</span>
        ))}
      </p>
    </div>
  );
}

type Change = TariffPreview['largeChanges'][number];
const listOf = (all: string[]) => all.join('، ');

const Warnings = ({ changes }: { changes: Change[] }) =>
  changes.length > 0 && (
    <Notice kind="warning">
      <Text
        id="largeChange"
        values={{
          amounts: listOf(changes.map(({ amount }) => textOf(amount))),
          // With a word between them, or the browser puts the numbers in the other order.
          old: changes.map(({ old }) => digits(old)).join(' و'),
          new: changes.map((change) => digits(change.new)).join(' و'),
        }}
      />
    </Notice>
  );

type ElsewhereProps = {
  preview: TariffPreview | undefined;
  periods: DraftPeriod[];
  isMine: (one: Pick<Change, 'period' | 'vehicleType'>) => boolean;
};
/** What is worth a second look in the prices that are not on the screen at the moment. */
function Elsewhere({ preview, periods, isMine }: ElsewhereProps) {
  const others = [...(preview?.largeChanges ?? []), ...(preview?.cheaperOutside ?? [])].filter(
    (one) => !isMine(one),
  );
  const names = new Set(
    others.map(({ period, vehicleType }) => `${textOf(vehicleType)} ${periods[period]?.name ?? ''}`),
  );
  return (
    names.size > 0 && (
      <Notice kind="warning">
        <Text id="lookElsewhere" values={{ where: listOf([...names]) }} />
      </Notice>
    )
  );
}

/** What one version changed, in words. */
const Changes = ({ now, old }: { now: Tariff; old: Tariff | undefined }): ReactNode => {
  if (!old) return now.number === 1 ? <Text id="firstTariff" /> : null;
  const changes = changesOf(old.periods, now.periods);
  return changes.length ? changes.join(' ') : <Text id="samePrices" />;
};

/** One sentence for each period that came or went, and one for each vehicle whose prices changed. */
function changesOf(before: TariffPeriod[], after: TariffPeriod[]): string[] {
  const nameOf = (one: TariffPeriod) => {
    const { date, ...words } = wordsOf(one);
    return date ? textOf('periodOnDate', { date, ...words }) : textOf('periodDaily', words);
  };
  // A period keeps its name when it only gets other hours. Two parts of the day may share one name.
  const olds = [...before];
  const pairs = after.map((now) => {
    const same = (one: TariffPeriod) => one.name === now.name && one.date === now.date;
    const at = Math.max(
      olds.findIndex((one) => same(one) && one.fromMinute === now.fromMinute),
      olds.some((one) => same(one) && one.fromMinute === now.fromMinute) ? -1 : olds.findIndex(same),
    );
    return { now, old: at < 0 ? undefined : olds.splice(at, 1)[0] };
  });
  // Two parts of a day with one name may change alike. Once says it.
  const all = [
    ...olds.map((gone) => textOf('periodGone', { period: nameOf(gone) })),
    ...pairs.flatMap(({ now, old }) => [
      ...(old && old.fromMinute === now.fromMinute && old.toMinute === now.toMinute
        ? []
        : [textOf(old ? 'periodHours' : 'periodNew', { period: nameOf(now) })]),
      ...VEHICLES.flatMap((vehicle) => {
        const [was, is] = [old?.rates[vehicle], now.rates[vehicle]];
        const lines = AMOUNTS.filter((amount) => was?.[amount] !== is[amount]).map((amount) =>
          was
            ? textOf('amountChanged', {
                amount: textOf(amount),
                old: digits(was[amount]),
                new: digits(is[amount]),
              })
            : `${textOf(amount)} ${digits(is[amount])}`,
        );
        return lines.length ? [`${textOf(vehicle)} ${now.name}: ${listOf(lines)}.`] : [];
      }),
    ]),
  ];
  return [...new Set(all)];
}
