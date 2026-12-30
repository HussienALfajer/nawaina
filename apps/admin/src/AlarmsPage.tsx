import {
  type Alarms,
  changeCitySettings,
  type OnDuty,
  readAlarms,
  type StaffPerson,
  tryBell,
} from '@nawaina/api-client';
import { Button, Field, Icon, Notice, Sheet, syrianDay, syrianTime, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useState } from 'react';
import { useAlarms } from './alarms.tsx';
import { Duty, hourOf } from './Duty.tsx';
import type { PersonalPageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, OfflineBar, RowLink, TableOf, useToast } from './parts.tsx';
import { failureText } from './request.tsx';
import { counted } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { latin } from './typed.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

const AGAIN_AFTER = 5_000;
const WEEK_HOURS = 168;

/** «الطوارئ» while nothing happens: who would answer, and what happened before (AC-11, AC-12). */
export function AlarmsPage({ person, onEnded }: PersonalPageProps) {
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readAlarms({ query: byItself ? { byItself: 'true' } : {}, signal }),
    [],
  );
  const { data, at, failure, again } = useLastAnswer<Alarms>(send, onEnded, AGAIN_AFTER);
  const online = useOnline();
  const { open } = useAlarms();
  const { say, toast } = useToast();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          {data.policePhone === null && <NoPolice {...{ person, onEnded, again, say }} />}
          {open.length === 0 && <Quiet onDuty={data.onDuty} {...{ onEnded, say }} />}
          <Duty person={person} onEnded={onEnded} onChanged={again} say={say} />
          <section className="ride-section" aria-labelledby="last-alarms">
            <h2 id="last-alarms">
              <Text id="lastAlarms" />
            </h2>
            <TableOf
              label={textOf('lastAlarms')}
              columns={[textOf('when_alarm'), textOf('who'), textOf('whatWasIt'), textOf('answeredWithin')]}
              icon="success"
              nothing={<Text id="noAlarmsYet" />}
              isLoading={false}
              look="alarms-table"
              rows={data.recent.map(({ id, pressedAt, side, name, ride, reason, answeredSeconds }) => ({
                id,
                cells: [
                  <RowLink key="when" to={`/alarms/${id}`}>
                    <span>
                      <bdi>{syrianDay(new Date(pressedAt))}</bdi>{' '}
                      <time>{syrianTime(new Date(pressedAt))}</time>
                    </span>
                  </RowLink>,
                  <>
                    {side === 'captain' ? <Text id="captainNamed" values={{ name }} /> : name}
                    {ride && <small className="quiet"> {ride}</small>}
                  </>,
                  reason,
                  answeredSeconds === null ? '' : howLong(answeredSeconds),
                ],
              }))}
            />
          </section>
        </>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
      {toast}
    </>
  );
}

const howLong = (seconds: number) => {
  const [minutes, rest] = [Math.floor(seconds / 60), seconds % 60];
  const parts = [
    minutes > 0 && counted('minute', minutes),
    (rest > 0 || !minutes) && counted('second', rest),
  ];
  return parts.filter(Boolean).join(textOf('and'));
};

type Say = (words: ReactNode) => void;

function Quiet({ onDuty, onEnded, say }: { onDuty: OnDuty[]; onEnded: () => void; say: Say }) {
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const [isAsked, setAsked] = useState(0);
  const hears = onDuty.some(({ panel }) => panel === 'open');
  const ringIt = async () => {
    // Every press rings anew.
    const answer = await send({ bell: isAsked }, (options) => tryBell(options));
    if (!answer) return;
    setAsked(isAsked + 1);
    say(
      answer.names.length > 0 ? (
        <Text id="bellRang" values={{ names: answer.names.join('، ') }} />
      ) : (
        <Text id="bellRangNowhere" />
      ),
    );
  };
  return (
    <div className="card roomy alarms-quiet">
      <span className="alarms-quiet-sign" data-hears={hears}>
        <Icon name={hears ? 'check' : 'voice-off'} />
      </span>
      <div>
        <b>
          <Text id="noAlarmNow" />
        </b>
        {onDuty.map(({ name, panel, until, hoursLeft }) => (
          <p key={name}>
            <Text
              id={hoursLeft >= WEEK_HOURS ? 'onDutyAlways' : 'onDutyUntil'}
              values={{ name, until: hourOf(until) }}
            />{' '}
            <Text id={`panel_${panel}`} />
          </p>
        ))}
        {onDuty.length === 0 ? (
          <p>
            <Text id="nobodyOnDuty" />
          </p>
        ) : (
          !hears && (
            <p>
              <Text id="everybodyFromTheFirst" />
            </p>
          )
        )}
        {failure && <Notice kind="error">{failureText(failure)}</Notice>}
      </div>
      <button
        type="button"
        className="small-button plain"
        disabled={!online || isBusy}
        aria-busy={isBusy}
        onClick={ringIt}
      >
        <Text id="tryBell" />
      </button>
    </div>
  );
}

type NoPoliceProps = {
  person: StaffPerson;
  onEnded: () => void;
  again: () => Promise<void>;
  say: Say;
};
function NoPolice({ person, onEnded, again, say }: NoPoliceProps) {
  const [isOpen, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const mayWrite = person.permissions.includes('changeSettings');
  const phone = typed.replace(/[\s().-]/g, '');
  const save = async () => {
    const body = { policePhone: phone };
    if (!(await send(body, (options) => changeCitySettings({ body, ...options }), again))) return;
    setOpen(false);
    say(<Text id="buttonIsThere" />);
  };
  return (
    <>
      <Notice
        kind="error"
        {...(mayWrite && { action: { text: <Text id="writeNumber" />, onPress: () => setOpen(true) } })}
      >
        <Text id={mayWrite ? 'noPoliceOwner' : 'noPolice'} />
      </Notice>
      <Sheet isOpen={isOpen} title={<Text id="policePhone" />} onClose={() => setOpen(false)}>
        <p>
          <Text id="policePhoneWhat" />
        </p>
        <Field
          label={textOf('theNumber')}
          kind="phone"
          value={typed}
          onChange={(value) => {
            setTyped(latin(value));
            forgetFailure();
          }}
        />
        {failure && <Notice kind="error">{failureText(failure)}</Notice>}
        <Button
          busy={isBusy}
          offline={!online}
          missing={/^\+?\d{3,15}$/.test(phone) ? undefined : <Text id="writeTheNumber" />}
          onPress={save}
        >
          <Text id="save" />
        </Button>
      </Sheet>
    </>
  );
}
