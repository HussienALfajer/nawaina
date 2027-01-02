import {
  type CitySettings,
  type CitySettingsChange,
  changeCitySettings,
  readCitySettings,
} from '@nawaina/api-client';
import { amount, Button, Notice, Sheet, shake, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useKept } from './kept.ts';
import type { PageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, useToast } from './parts.tsx';
import { failureText } from './request.tsx';
import { counted } from './rides.tsx';
import { Text, type TextId, textOf } from './texts.ts';
import { decimalOf, digitsOf, latin } from './typed.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

type NumberName = keyof CitySettings['numbers'];
/** Which way a number makes a ride dearer. Then it counts from the next midnight on (INV-8). */
type Dearer = 'higher' | 'lower';
type Line = { name: NumberName; label: TextId; unit?: TextId; below?: TextId; dearer?: Dearer };

/** In the order of the approved drawing. */
const SECTIONS: { title: TextId; lines: Line[] }[] = [
  {
    title: 'dispatch',
    lines: [
      { name: 'captainsPerRound', label: 'captainsPerRound' },
      { name: 'offerSeconds', label: 'offerSeconds', unit: 'seconds' },
      { name: 'searchSeconds', label: 'searchSeconds', unit: 'seconds' },
      { name: 'pickupMaxMetres', label: 'pickupMaxMetres', unit: 'kilometres' },
    ],
  },
  {
    title: 'toAleppo',
    lines: [
      { name: 'aleppoPickupMaxMetres', label: 'aleppoPickupMaxMetres', unit: 'kilometres' },
      { name: 'aleppoOfferSeconds', label: 'aleppoOfferSeconds', unit: 'seconds' },
      { name: 'aleppoSearchSeconds', label: 'aleppoSearchSeconds', unit: 'seconds' },
      {
        ...{ name: 'aleppoStopRestPercent', label: 'aleppoStopRestPercent', unit: 'percent' },
        ...{ below: 'aleppoStopRestPercentWhat', dearer: 'higher' },
      },
    ],
  },
  {
    title: 'cancelling',
    lines: [
      { name: 'freeCancelMinutes', label: 'freeCancelMinutes', unit: 'minutes', dearer: 'lower' },
      { name: 'captainLateMinutes', label: 'captainLateMinutes', unit: 'minutes', dearer: 'higher' },
      { name: 'penaltiesBeforeTalk', label: 'penaltiesBeforeTalk', below: 'penaltiesBeforeTalkWhat' },
    ],
  },
  {
    title: 'waitingAtCustomer',
    lines: [
      { name: 'noShowMinutes', label: 'noShowMinutes', unit: 'minutes', dearer: 'lower' },
      { name: 'waitingMinutePrice', label: 'waitingMinutePrice', unit: 'inSyrianPounds', dearer: 'higher' },
      { name: 'waitingMostMinutes', label: 'waitingMostMinutes', unit: 'minutes', dearer: 'higher' },
    ],
  },
  {
    title: 'startCode',
    lines: [{ name: 'startCodeTries', label: 'startCodeTries', below: 'startCodeTriesWhat' }],
  },
  {
    title: 'signInCode',
    lines: [
      { name: 'signInCodeMinutes', label: 'signInCodeMinutes', unit: 'minutes' },
      { name: 'signInCodeTries', label: 'signInCodeTries' },
      {
        ...{ name: 'messagesPerNumberPerDay', label: 'messagesPerNumberPerDay' },
        below: 'messagesPerNumberPerDayWhat',
      },
    ],
  },
];
const NAMES = SECTIONS.flatMap(({ lines }) => lines.map(({ name }) => name));

/** The server counts in metres and minor units; people here say kilometres and pounds. */
const SCALES: Partial<Record<NumberName, number>> = {
  ...{ pickupMaxMetres: 1_000, aleppoPickupMaxMetres: 1_000 },
  waitingMinutePrice: 100,
};
const scaleOf = (name: NumberName) => SCALES[name] ?? 1;
const shownAs = (name: NumberName, value: number) => String(value / scaleOf(name));
/** What was typed as the server counts, or nothing when it is no such number. */
const countOf = (name: NumberName, typed: string): number | undefined => {
  if (!/^\d+(\.\d+)?$/.test(typed)) return undefined;
  const value = Number((Number(typed) * scaleOf(name)).toFixed(3));
  return Number.isInteger(value) ? value : undefined;
};
const typedNumber = (name: NumberName, typed: string) =>
  scaleOf(name) !== 1_000 ? digitsOf(typed, 4) : decimalOf(typed, 3);

export function SettingsPage({ onEnded }: PageProps) {
  const send = useCallback((signal: AbortSignal) => readCitySettings({ signal }), []);
  const { data, at, failure, again } = useLastAnswer<CitySettings>(send, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <AllSettings first={data} onEnded={onEnded} />
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

/** What was saved last, also when it counts only from midnight on: otherwise nobody could take that back. */
const lastSaved = ({ value, next }: CitySettings['numbers'][NumberName]) => next?.value ?? value;
const isDearer = (way: Dearer | undefined, value: number, now: number) =>
  way === 'higher' ? value > now : way === 'lower' && value < now;

/** The two numbers that phones call. */
const PHONES = ['supportPhone', 'policePhone'] as const;
type PhoneName = (typeof PHONES)[number];
const isPhoneName = (name: string): name is PhoneName => PHONES.some((one) => one === name);
type Typed = Partial<Record<NumberName | PhoneName, string>>;

function AllSettings({ first, onEnded }: PageProps & { first: CitySettings }) {
  const [settings, setSettings] = useState(first);
  useEffect(() => setSettings(first), [first]);
  const [typed, setTyped] = useKept<Typed>('settings', {});
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const { say, toast } = useToast();
  const online = useOnline();
  const page = useRef<HTMLDivElement>(null);

  const savedOf = (name: NumberName | PhoneName) =>
    isPhoneName(name) ? (settings[name] ?? '') : shownAs(name, lastSaved(settings.numbers[name]));
  const shown = (name: NumberName | PhoneName) => typed[name] ?? savedOf(name);
  const changed = [...NAMES, ...PHONES].filter((name) => shown(name) !== savedOf(name));
  const isNumberWrong = (name: NumberName) => {
    const { least, most } = settings.numbers[name];
    const value = countOf(name, shown(name));
    return value === undefined || value < least || value > most;
  };
  const phoneOf = (name: PhoneName) => shown(name).replace(/[\s().-]/g, '');
  const isPhoneWrong = (name: PhoneName) => phoneOf(name) !== '' && !/^\+?\d{3,15}$/.test(phoneOf(name));
  const type = (name: NumberName | PhoneName, value: string) => {
    setTyped({ ...typed, [name]: value });
    forgetFailure();
  };

  const save = async () => {
    if (NAMES.some(isNumberWrong) || PHONES.some(isPhoneWrong)) {
      const wrong = page.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
      wrong?.focus();
      shake(wrong?.closest('.number-line'));
      return;
    }
    const numbers = Object.fromEntries(
      changed
        .filter((name) => !isPhoneName(name))
        .map((name) => [name, countOf(name, shown(name)) as number]),
    );
    const body: CitySettingsChange = {
      ...(Object.keys(numbers).length > 0 && { numbers }),
      ...Object.fromEntries(
        PHONES.filter((name) => changed.includes(name)).map((name) => [name, phoneOf(name) || null]),
      ),
    };
    const saved = await send(body, (options) => changeCitySettings({ body, ...options }));
    if (!saved) return;
    setSettings(saved);
    // What was typed while this was on its way is not saved yet.
    setTyped((now) => {
      const names = Object.keys(now) as (keyof Typed)[];
      return Object.fromEntries(
        names.filter((name) => now[name] !== typed[name]).map((name) => [name, now[name]]),
      );
    });
    const waits = NAMES.some((name) => name in numbers && saved.numbers[name].next);
    say(<Text id={waits ? 'settingsSavedForMidnight' : 'settingsSaved'} />);
  };
  /** From when a number counts, where that is not at once. */
  const fromWhen = ({ name, dearer }: Line) => {
    const { value: now, next } = settings.numbers[name];
    const value = countOf(name, shown(name));
    if (next && value === next.value) {
      return (
        <Text id="nextAtMidnight" values={{ now: shownAs(name, now), next: shownAs(name, next.value) }} />
      );
    }
    return value !== undefined && isDearer(dearer, value, now) && <Text id="beginsAtMidnight" />;
  };

  return (
    <>
      <div className="sections" ref={page}>
        {SECTIONS.map(({ title, lines }) => (
          <Section key={title} title={title}>
            {lines.map(({ name, label, unit, below, dearer }) => (
              <SettingLine
                key={name}
                label={label}
                unit={unit}
                below={fromWhen({ name, label, dearer }) || (below && <Text id={below} />)}
                value={shown(name)}
                onChange={(value) => type(name, typedNumber(name, value))}
                wrong={
                  isNumberWrong(name) && (
                    <Text
                      id="range"
                      values={{
                        least: shownAs(name, settings.numbers[name].least),
                        most: shownAs(name, settings.numbers[name].most),
                      }}
                    />
                  )
                }
              />
            ))}
          </Section>
        ))}
        <Section title="whatCustomerReads">
          {NAMES.some(isNumberWrong) ? (
            <p className="quiet">
              <Text id="completeTheNumbers" />
            </p>
          ) : (
            <WhatCustomerReads of={(name) => countOf(name, shown(name)) ?? 0} />
          )}
        </Section>
        <Section title="supportNumber">
          <SettingLine
            label="supportPhone"
            below={<Text id="supportPhoneWhat" />}
            value={shown('supportPhone')}
            onChange={(value) => type('supportPhone', latin(value))}
            wrong={isPhoneWrong('supportPhone') && <Text id="phoneWrong" />}
            isPhone
          />
          <SettingLine
            label="policePhone"
            below={<Text id="policePhoneWhat" />}
            value={shown('policePhone')}
            onChange={(value) => type('policePhone', latin(value))}
            wrong={isPhoneWrong('policePhone') && <Text id="phoneWrong" />}
            isPhone
          />
        </Section>
        <Announcement settings={settings} onSaved={setSettings} onEnded={onEnded} say={say} />
        <Pause settings={settings} onSaved={setSettings} onEnded={onEnded} say={say} />
      </div>
      {changed.length > 0 && (
        <section className="save-bar" aria-label={textOf('unsaved')}>
          {failure && <Notice kind="error">{failureText(failure)}</Notice>}
          <b role="status">
            {changed.length === 1 ? (
              <Text id="oneUnsaved" />
            ) : changed.length === 2 ? (
              <Text id="twoUnsaved" />
            ) : (
              <Text id="manyUnsaved" values={{ count: changed.length }} />
            )}
          </b>
          <button
            type="button"
            className="save-undo"
            disabled={isBusy}
            onClick={() => {
              setTyped({});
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

/** So little is the least that anybody pays in cash, in minor units. */
const NOTE = 10_00;
/** The sentences of the two apps, with the numbers that stand in the fields now. */
function WhatCustomerReads({ of }: { of: (name: NumberName) => number }) {
  const [free, wait] = [of('freeCancelMinutes'), of('noShowMinutes')];
  const [price, most] = [of('waitingMinutePrice'), of('waitingMostMinutes')];
  // As the apps say it: a price that is no whole note, but half of one, is said for two minutes.
  const isForTwo = price % NOTE !== 0 && (2 * price) % NOTE === 0;
  const step = isForTwo
    ? textOf('step_eachMinutes', { amount: amount(2 * price), time: counted('minute', 2) })
    : textOf('step_eachMinute', { amount: amount(price) });
  return (
    <>
      <p>
        {free > 0 ? (
          <Text id="reads_cancel" values={{ time: counted('minute', free) }} />
        ) : (
          <Text id="reads_cancelNever" />
        )}
      </p>
      <p>
        <Text
          id="reads_wait"
          values={{
            ...{ free: counted('minute', wait), step },
            most: amount(Math.floor((most * price) / NOTE) * NOTE),
          }}
        />
      </p>
    </>
  );
}

export const Section = ({ title, children }: { title: TextId; children: ReactNode }) => (
  <section>
    <h2>
      <Text id={title} />
    </h2>
    <div className="card roomy">{children}</div>
  </section>
);

type SettingLineProps = {
  label: TextId;
  unit?: TextId | undefined;
  below?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  wrong: ReactNode;
  isPhone?: boolean;
};
export function SettingLine({
  label,
  unit,
  below,
  value,
  onChange,
  wrong,
  isPhone = false,
}: SettingLineProps) {
  const id = useId();
  return (
    <div className="number-line" data-phone={isPhone}>
      <label htmlFor={id}>
        <Text id={label} />{' '}
        {unit && (
          <small>
            <Text id={unit} />
          </small>
        )}
        {below && <small className="below">{below}</small>}
      </label>
      <input
        id={id}
        dir="ltr"
        inputMode={isPhone ? 'tel' : 'decimal'}
        autoComplete="off"
        placeholder={isPhone ? textOf('notWritten') : undefined}
        value={value}
        aria-invalid={Boolean(wrong)}
        aria-describedby={`${id}-wrong`}
        onChange={(event) => onChange(event.target.value)}
      />
      {/* Always there, because a screen reader announces only what changes inside it. */}
      <p id={`${id}-wrong`} className="wrong" aria-live="polite">
        {wrong}
      </p>
    </div>
  );
}

type OwnSection = PageProps & {
  settings: CitySettings;
  onSaved: (settings: CitySettings) => void;
  say: (words: ReactNode) => void;
};
const LONGEST_MESSAGE = 90;

/** One sentence for everybody who opens the app. It ends by itself at midnight. */
function Announcement({ settings: { announcement }, onSaved, onEnded, say }: OwnSection) {
  const [text, setText] = useKept('announcement', '');
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const id = useId();
  const save = async (next: string | null) => {
    const body = { announcement: next };
    const saved = await send(body, (options) => changeCitySettings({ body, ...options }));
    if (!saved) return;
    onSaved(saved);
    if (next !== null) setText((now) => (now === text ? '' : now));
    say(<Text id={next === null ? 'messageGone' : 'messageSaved'} />);
  };
  return (
    <Section title="messageToAll">
      {announcement && (
        <Notice kind="information">
          <Text id="messageShown" /> «{announcement.text}»
        </Notice>
      )}
      <div className="text-line">
        <label htmlFor={id}>
          <Text id="messageWhere" />
        </label>
        <textarea
          id={id}
          rows={2}
          value={text}
          placeholder={textOf('messageExample')}
          onChange={(event) => setText(event.target.value.replace(/\n/g, ' ').slice(0, LONGEST_MESSAGE))}
        />
        <small>
          <Text
            id={LONGEST_MESSAGE - text.length > 10 ? 'lettersLeft' : 'fewLettersLeft'}
            values={{ count: LONGEST_MESSAGE - text.length }}
          />
        </small>
      </div>
      {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      <div className="actions">
        <button
          type="button"
          className="small-button"
          disabled={!text.trim() || !online || isBusy}
          onClick={() => save(text.trim())}
        >
          <Text id="showMessage" />
        </button>
        {announcement && (
          <button
            type="button"
            className="small-button plain"
            disabled={!online || isBusy}
            onClick={() => save(null)}
          >
            <Text id="hideMessage" />
          </button>
        )}
      </div>
    </Section>
  );
}

type Reason = NonNullable<CitySettings['ordersPaused']>['reason'];
const REASONS = ['repair', 'roads_unsafe', 'storm'] as const satisfies Reason[];

function Pause({ settings: { ordersPaused }, onSaved, onEnded, say }: OwnSection) {
  const [isOpen, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>();
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const save = async (next: Reason | null) => {
    const body = { ordersPaused: next };
    const saved = await send(body, (options) => changeCitySettings({ body, ...options }));
    if (!saved) return;
    onSaved(saved);
    setOpen(false);
    setReason(undefined);
    say(<Text id={next === null ? 'ordersBack' : 'ordersStopped'} />);
  };
  const problem = failure && <Notice kind="error">{failureText(failure)}</Notice>;
  return (
    <Section title="stopOrders">
      <p>
        <Text id="stopOrdersWhat" />
      </p>
      {ordersPaused ? (
        <>
          <Notice kind="warning">
            <Text id="ordersAreStopped" />
          </Notice>
          <p className="pair">
            <span>
              <Text id="reason" />
            </span>
            <b>
              <Text id={ordersPaused.reason} />
            </b>
          </p>
          {problem}
          <Button busy={isBusy} offline={!online} onPress={() => save(null)}>
            <Text id="allowOrders" />
          </Button>
        </>
      ) : (
        <Button kind="danger" offline={!online} onPress={() => setOpen(true)}>
          <Text id="stop" />
        </Button>
      )}
      <Sheet isOpen={isOpen} title={<Text id="stopQuestion" />} onClose={() => setOpen(false)}>
        <p>
          <Text id="stopQuestionWhat" />
        </p>
        <fieldset className="chips wrapping" aria-label={textOf('reason')}>
          {REASONS.map((one) => (
            <button key={one} type="button" aria-pressed={reason === one} onClick={() => setReason(one)}>
              <Text id={one} />
            </button>
          ))}
        </fieldset>
        {problem}
        <Button
          kind="danger"
          busy={isBusy}
          offline={!online}
          missing={reason ? undefined : <Text id="needsReason" />}
          onPress={() => reason && save(reason)}
        >
          <Text id="stopNow" />
        </Button>
      </Sheet>
    </Section>
  );
}
