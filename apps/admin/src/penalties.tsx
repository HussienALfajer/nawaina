// What a customer owes captains whom they let down, in their file and on the page of a ride (S-028).
import {
  allowOneOrder,
  type CustomerFile,
  type CustomerPenalty,
  endAllowance,
  waivePenalty,
} from '@nawaina/api-client';
import { amount, Button, Notice, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useState } from 'react';
import { goTo } from './address.ts';
import { when } from './money.tsx';
import { type Kind, Pill } from './parts.tsx';
import { Question } from './Question.tsx';
import { type Failure, failureText } from './request.tsx';
import { Text, type TextId } from './texts.ts';
import { useSend } from './use-send.ts';

const STATES: Record<CustomerPenalty['state'], { kind: Kind; words: TextId }> = {
  open: { kind: 'warn', words: 'penalty_open' },
  objected: { kind: 'info', words: 'penalty_objected' },
  paid: { kind: 'good', words: 'penalty_paid' },
  waived: { kind: 'quiet', words: 'penalty_isWaived' },
  lapsed: { kind: 'quiet', words: 'penalty_lapsed' },
};
type PenaltyStateProps = Pick<CustomerPenalty, 'state'> & { isCollecting?: boolean; isDecided?: boolean };
export const PenaltyState = ({ state, isCollecting = false, isDecided = false }: PenaltyStateProps) => (
  <Pill kind={isCollecting ? 'info' : STATES[state].kind}>
    <Text
      id={
        isCollecting
          ? 'penalty_collecting'
          : isDecided && state === 'waived'
            ? 'penalty_isWaivedAfter'
            : STATES[state].words
      }
    />
  </Pill>
);

const REFUSALS: Record<string, TextId> = {
  collecting: 'collectedNow',
  objected: 'decideObjectionFirst',
};
const whyNot = (failure: Failure): ReactNode => {
  const { code, reason = '' } = failure.problem ?? {};
  if (code === 'penalty_closed') return <Text id={REFUSALS[reason] ?? 'changedBefore'} />;
  return code === 'transition_refused' ? <Text id="changedBefore" /> : failureText(failure);
};

type Props = {
  customer: CustomerFile;
  mayDecide: boolean;
  again: () => Promise<void>;
  onEnded: () => void;
  say: (words: ReactNode) => void;
};
/** What is open and what became of the rest, and how somebody orders again who owes too many (AC-13, AC-14). */
export function PenaltiesOfCustomer({ customer, mayDecide, again, onEnded, say }: Props) {
  const { id, now, penalties, owed, mustTalk, allowance } = customer;
  const [open, setOpen] = useState<CustomerPenalty | 'allow'>();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const today = new Date(now);
  const show = (next: typeof open) => {
    forgetFailure();
    setOpen(next);
  };
  const save = async (reason: string) => {
    if (!open) return;
    const [path, body] = [{ id }, { reason }];
    const done = await send(
      [open === 'allow' ? open : open.id, id, reason],
      (options) =>
        open === 'allow'
          ? allowOneOrder({ path, body, ...options })
          : waivePenalty({ path: { id, penaltyId: open.id }, body, ...options }),
      again,
    );
    if (done === undefined) return again();
    say(<Text id={open === 'allow' ? 'allowedNow' : 'forgiven'} />);
    show(undefined);
  };
  const takeBack = async () => {
    const done = await send(
      ['take back', id, allowance?.at],
      (options) => endAllowance({ path: { id }, ...options }),
      again,
    );
    if (done === undefined) return again();
    say(<Text id="allowanceBack" />);
  };
  return (
    <>
      <section className="ride-section" aria-labelledby="his-penalties">
        <h2 id="his-penalties">
          {owed > 0 ? (
            <Text id="unpaidPenalties" values={{ amount: amount(owed) }} />
          ) : (
            <Text id="penalties" />
          )}
        </h2>
        <div className="card roomy">
          {penalties.length === 0 ? (
            <p>
              <Text id="nothingOwed" />
            </p>
          ) : (
            <ul className="accounts owed">
              {penalties.map((one) => (
                <li key={one.id}>
                  <span>
                    <b>
                      <Text id={`owes_${one.why}`} values={{ amount: amount(one.amount) }} />
                    </b>
                    <small>
                      <Text
                        id="owedFor"
                        values={{
                          ...{ when: when(one.at, today), ride: one.ride.number, captain: one.captain },
                        }}
                      />
                    </small>
                    {one.reason && <small className="as-written">{one.reason}</small>}
                  </span>
                  {one.state === 'objected' && mayDecide ? (
                    <>
                      <PenaltyState {...one} />
                      <button
                        type="button"
                        className="small-button plain"
                        onClick={() => goTo(`/complaints/objection/${one.id}`)}
                      >
                        <Text id="openObjection" />
                      </button>
                    </>
                  ) : one.state === 'open' && !one.isCollecting ? (
                    <button
                      type="button"
                      className="small-button"
                      disabled={!online}
                      onClick={() => show(one)}
                    >
                      <Text id="forgive" />
                    </button>
                  ) : (
                    <PenaltyState {...one} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      {(mustTalk || allowance) && (
        <section className="ride-section" aria-labelledby="let-him-order">
          <h2 id="let-him-order">
            <Text id="letHimOrder" />
          </h2>
          <div className="card roomy">
            <p>
              <Text id="letHimOrderWhat" />
            </p>
            {allowance ? (
              <>
                <Pill kind="good">
                  <Text id="allowedOne" />
                </Pill>
                <small className="quiet">
                  {allowance.by}، {when(allowance.at, today)}: <span dir="auto">{allowance.reason}</span>
                </small>
                {failure && !open && <Notice kind="error">{whyNot(failure)}</Notice>}
                <button
                  type="button"
                  className="small-button plain"
                  disabled={!online || isBusy}
                  aria-busy={isBusy}
                  onClick={takeBack}
                >
                  <Text id="undo" />
                </button>
              </>
            ) : (
              <Button offline={!online} onPress={() => show('allow')}>
                <Text id="allowOne" />
              </Button>
            )}
          </div>
        </section>
      )}
      <Sheet
        isOpen={open !== undefined}
        title={
          open &&
          (open === 'allow' ? (
            <Text id="allowOneTitle" />
          ) : (
            <Text id="forgiveTitle" values={{ amount: amount(open.amount) }} />
          ))
        }
        onClose={() => show(undefined)}
      >
        {open && (
          <Question
            key={open === 'allow' ? open : open.id}
            text={
              open === 'allow' ? (
                <>
                  {owed > 0 ? (
                    <Text id="allowOneAsk" values={{ amount: amount(owed) }} />
                  ) : (
                    <Text id="allowOneFree" />
                  )}
                </>
              ) : (
                <Text id="forgiveWhat" />
              )
            }
            reasons={
              open === 'allow' ? ['allow_agreed', 'allow_urgent'] : ['forgive_first', 'forgive_urgent']
            }
            {...(open !== 'allow' && { own: 'reasonForBoth' as const })}
            go={open === 'allow' ? 'allowIt' : 'forgive'}
            isBusy={isBusy}
            failure={failure}
            explain={whyNot}
            onGo={save}
          />
        )}
      </Sheet>
    </>
  );
}
