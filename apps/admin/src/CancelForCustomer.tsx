import {
  type AdminRide,
  type CancellingForCustomer,
  cancelForCustomer,
  readCancelling,
} from '@nawaina/api-client';
import { amount, Button, Notice, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useId, useState } from 'react';
import { Question } from './Question.tsx';
import { failureText } from './request.tsx';
import { counted } from './rides.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** As long ago as the server lets a call have been. */
const MOST_MINUTES = 15;
/** The cost rises while the sheet is open, and the customer is on the phone. In milliseconds. */
const LOOK_EVERY = 5_000;
const CANCELLABLE: AdminRide['state'][] = ['searching', 'accepted', 'arrived'];

type Props = {
  ride: AdminRide;
  again: () => Promise<void>;
  onEnded: () => void;
  say: (words: ReactNode) => void;
};
/** «ألغِ عن الزبون»: for somebody who called because their phone cannot (RIDE-30, AC-14). */
export function CancelForCustomer({ ride, ...shared }: Props) {
  const [isOpen, setOpen] = useState(false);
  const online = useOnline();
  const isPossible = CANCELLABLE.includes(ride.state);
  if (!isPossible && !isOpen) return null;
  return (
    <>
      {isPossible && (
        <Button kind="secondary" offline={!online} onPress={() => setOpen(true)}>
          <Text id="cancelForCustomer" />
        </Button>
      )}
      <Sheet isOpen={isOpen} title={<Text id="cancelForTitle" />} onClose={() => setOpen(false)}>
        {isOpen && <Ask rideId={ride.id} {...shared} onDone={() => setOpen(false)} />}
      </Sheet>
    </>
  );
}

type AskProps = Omit<Props, 'ride'> & { rideId: string; onDone: () => void };
function Ask({ rideId: id, again, onEnded, say, onDone }: AskProps) {
  const [minutesAgo, setMinutesAgo] = useState(0);
  /** Dearer than what stood here: said once, until something else is chosen. */
  const [isDearer, setDearer] = useState(false);
  const field = useId();
  const read = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readCancelling({ path: { id }, query: { minutesAgo, ...(byItself && { byItself: 'true' }) }, signal }),
    [id, minutesAgo],
  );
  const cost = useLastAnswer<CancellingForCustomer>(read, onEnded, LOOK_EVERY);
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded, ({ code }) => {
    const costsMore = code === 'cancel_costs_more';
    if (costsMore) setDearer(true);
    return costsMore;
  });
  // What belongs to another minute says nothing about this one.
  const data = cost.isOfAnother ? undefined : cost.data;
  const save = async (reason: string) => {
    if (!data) return;
    setDearer(false);
    const body = { minutesAgo, shownPenalty: data.costs, reason };
    const done = await send(
      ['cancel', id, body],
      (options) => cancelForCustomer({ path: { id }, body, ...options }),
      again,
    );
    if (done !== undefined) {
      say(<Text id="cancelledFor" />);
      return onDone();
    }
    await cost.again();
  };
  return (
    <Question
      text={<Text id="cancelForWhat" />}
      reasons={['cancel_noInternet', 'cancel_changedMind', 'cancel_late']}
      go="cancelForGo"
      isDanger
      isBusy={isBusy}
      failure={failure}
      explain={(why) =>
        why.problem?.code === 'transition_refused' ? <Text id="cannotCancelNow" /> : failureText(why)
      }
      missing={
        !data ? <Text id="whatHePays" /> : !data.isPossible ? <Text id="cannotCancelNow" /> : undefined
      }
      last={
        <>
          <b role="status">
            {!data ? (
              cost.failure ? (
                failureText(cost.failure)
              ) : (
                <Text id="whatHePays" />
              )
            ) : !data.isPossible ? (
              <Text id="cannotCancelNow" />
            ) : data.costs > 0 ? (
              <Text id="hePays" values={{ amount: amount(data.costs) }} />
            ) : (
              <Text id="hePaysNothing" />
            )}
          </b>
          {isDearer && !failure && data && data.costs > 0 && (
            <Notice kind="warning">
              <Text id="costsMoreNow" values={{ amount: amount(data.costs) }} />
            </Notice>
          )}
        </>
      }
      onGo={save}
    >
      <div className="text-line">
        <label htmlFor={field}>
          <Text id="whenDidHeCall" />
        </label>
        <select
          id={field}
          value={minutesAgo}
          disabled={isBusy}
          onChange={(event) => {
            setMinutesAgo(Number(event.target.value));
            setDearer(false);
            forgetFailure();
          }}
        >
          {Array.from({ length: MOST_MINUTES + 1 }, (_, minutes) => minutes).map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes === 0 ? textOf('now') : textOf('beforeSoLong', { time: counted('minute', minutes) })}
            </option>
          ))}
        </select>
      </div>
    </Question>
  );
}
