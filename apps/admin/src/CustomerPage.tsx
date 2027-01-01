import { type CustomerFile, readCustomer, restoreCustomer, suspendCustomer } from '@nawaina/api-client';
import {
  amount,
  Button,
  dayAndMonth,
  Icon,
  Nothing,
  Notice,
  Sheet,
  syrianDate,
  useOnline,
} from '@nawaina/web';
import { type ReactNode, useCallback, useState } from 'react';
import { goTo } from './address.ts';
import { CustomerState } from './CustomersPage.tsx';
import { since } from './captains.tsx';
import { LostPhone } from './LostPhone.tsx';
import { Pair, when, whichDay } from './money.tsx';
import type { OnePageProps } from './pages.ts';
import { Avatar, LoadingCards, NotOpened, NotRefreshed, OfflineBar, Pill, useToast } from './parts.tsx';
import { PenaltiesOfCustomer } from './penalties.tsx';
import { Question } from './Question.tsx';
import { type Failure, failureText } from './request.tsx';
import { Text, type TextId } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** «ملف زبون»: who they are to us, and whether they may order (AC-5 and AC-6). */
export function CustomerPage({ id, person, onEnded }: OnePageProps) {
  const read = useCallback((signal: AbortSignal) => readCustomer({ path: { id }, signal }), [id]);
  const { data, at, failure, again } = useLastAnswer<CustomerFile>(read, onEnded);
  const online = useOnline();
  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <One
            customer={data}
            mayAnswer={person.permissions.includes('answerPeople')}
            mayDecide={person.permissions.includes('decideComplaints')}
            {...{ again, onEnded }}
          />
        </>
      ) : failure?.problem?.code === 'not_found' ? (
        <div className="card">
          <Nothing picture={<Icon name="account" />} title={<Text id="noSuchCustomer" />} text="">
            <Button kind="secondary" onPress={() => goTo('/customers')}>
              <Text id="toCustomers" />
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

const whyNot = (failure: Failure): ReactNode =>
  failure.problem?.code === 'transition_refused' ? <Text id="changedBefore" /> : failureText(failure);

type Open = 'suspend' | 'restore';
const ASKS: Record<Open, { title: TextId; text: TextId; reasons: TextId[]; go: TextId; done: TextId }> = {
  suspend: {
    ...{ title: 'suspendThis', text: 'suspendCustomerWhat', go: 'suspendAccount', done: 'accountSuspended' },
    reasons: ['why_notPaid', 'why_hurtful', 'why_double'],
  },
  restore: {
    ...{ title: 'restoreThis', text: 'restoreCustomerWhat', go: 'restoreAccount', done: 'accountRestored' },
    reasons: ['restore_paid', 'restore_ourMistake'],
  },
};

type OneProps = {
  customer: CustomerFile;
  mayAnswer: boolean;
  mayDecide: boolean;
  again: () => Promise<void>;
  onEnded: () => void;
};
function One({ customer, mayAnswer, mayDecide, again, onEnded }: OneProps) {
  const { id, name, rides, average, discount, suspension, isGone, now, conversationId } = customer;
  const [open, setOpen] = useState<Open>();
  const { say, toast } = useToast();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const today = new Date(now);
  const show = (next: Open | undefined) => {
    forgetFailure();
    setOpen(next);
  };
  const small = (words: TextId, next: Open, look = '') => (
    <button type="button" className={`small-button ${look}`} disabled={!online} onClick={() => show(next)}>
      <Text id={words} />
    </button>
  );
  const asked = open && ASKS[open];
  const save = async (reason: string) => {
    if (!open || !asked) return;
    const path = { id };
    const done = await send(
      [open, id, reason],
      (options) =>
        open === 'suspend'
          ? suspendCustomer({ path, body: { reason }, ...options })
          : restoreCustomer({ path, body: { reason }, ...options }),
      again,
    );
    if (done === undefined) return again();
    say(<Text id={asked.done} />);
    show(undefined);
  };
  return (
    <>
      <div className="ride-head person-head">
        <Avatar name={name} />
        <b>{name}</b>
        {isGone ? (
          <Pill kind="quiet">
            <Text id="accountDeleted" />
          </Pill>
        ) : (
          <>
            <span className="quiet">{since(customer.since)}</span>
            {suspension ? (
              <Pill kind="warn">
                <Text id="suspendedSince" values={{ day: whichDay(suspension.at, today) }} />
              </Pill>
            ) : customer.mustTalk ? (
              <Pill kind="warn">
                <Text id="cannotOrder" />
              </Pill>
            ) : (
              <CustomerState isSuspended={false} />
            )}
            {suspension ? small('restoreAccount', 'restore') : small('suspendHim', 'suspend', 'danger')}
          </>
        )}
      </div>
      {customer.mustTalk && !isGone && (
        <Notice kind="warning">
          <Text id="mustTalkWhat" />
        </Notice>
      )}
      {suspension && (
        <div className="card roomy">
          <Pair name={<Text id="customerSuspendedBy" />}>
            {suspension.by ? (
              `${suspension.by}، ${when(suspension.at, today)}`
            ) : (
              <Text
                id="cameBackSuspended"
                values={{
                  until: dayAndMonth(syrianDate(new Date(suspension.until ?? now)), { withYear: true }),
                }}
              />
            )}
          </Pair>
          <Pair name={<Text id="whatCustomerRead" />}>
            <span dir="auto">{suspension.reason}</span>
          </Pair>
        </div>
      )}
      <div className="card roomy">
        <Pair name={<Text id="hisRides" />}>{rides}</Pair>
        <Pair name={<Text id="captainsRateHim" />}>
          {average === null ? <Text id="notRatedYet" /> : <bdi>★ {average.toFixed(1)}</bdi>}
        </Pair>
        <Pair name={<Text id="unusedDiscount" />}>
          {discount > 0 ? amount(discount) : <Text id="nothing" />}
        </Pair>
      </div>
      {(!isGone || customer.penalties.length > 0) && (
        <PenaltiesOfCustomer {...{ customer, mayDecide, again, onEnded, say }} />
      )}
      {!isGone && (
        <LostPhone side="customer" {...{ id, say, onEnded }}>
          {conversationId && mayAnswer && (
            <button
              type="button"
              className="small-button plain"
              onClick={() => goTo(`/conversations?with=${conversationId}`)}
            >
              <Text id="openTheConversation" />
            </button>
          )}
        </LostPhone>
      )}
      <Sheet
        isOpen={open !== undefined}
        title={asked && <Text id={asked.title} />}
        onClose={() => show(undefined)}
      >
        {asked && (
          <Question
            key={open}
            text={<Text id={asked.text} />}
            reasons={asked.reasons}
            go={asked.go}
            isDanger={open === 'suspend'}
            isBusy={isBusy}
            failure={failure}
            explain={whyNot}
            onGo={save}
          />
        )}
      </Sheet>
      {toast}
    </>
  );
}
