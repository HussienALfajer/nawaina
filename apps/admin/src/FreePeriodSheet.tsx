import { endFreePeriod, readCommissionTerms, type TermsPage } from '@nawaina/api-client';
import { dayAndMonth, Notice, Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useState } from 'react';
import { lastFreeDay } from './money.tsx';
import type { PageProps } from './pages.ts';
import { Chips, LoadingCards, NotOpened } from './parts.tsx';
import { Question } from './Question.tsx';
import { Text, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** How many ends of a month are offered. */
const CHOICES = 6;
const read = (signal: AbortSignal) => readCommissionTerms({ signal });
/** The last days of the months from the soonest one that is allowed, and later than what captains read already. */
function endsOf({ earliestLastDay, freeUntil }: TermsPage): string[] {
  const [year = 0, month = 0] = earliestLastDay.split('-').map(Number);
  return Array.from({ length: CHOICES + 1 }, (_, later) =>
    new Date(Date.UTC(year, month + later, 0)).toISOString().slice(0, 10),
  )
    .filter((day) => !freeUntil || day > lastFreeDay(freeUntil))
    .slice(0, CHOICES);
}

type Props = PageProps & {
  isOpen: boolean;
  /** Captains read an end already. */
  isExtended?: boolean;
  onClose: () => void;
  onSaved: (words: ReactNode, terms: TermsPage) => Promise<void> | void;
};
/** Until when nothing is taken. Captains plan with it, so it only ever moves away (MON-10). */
export const FreePeriodSheet = ({ isOpen, isExtended = false, onClose, ...rest }: Props) => (
  <Sheet isOpen={isOpen} title={<Text id={isExtended ? 'extendUntil' : 'whenFreeEnds'} />} onClose={onClose}>
    {isOpen && <Ends {...rest} isExtended={isExtended} />}
  </Sheet>
);

function Ends({ onEnded, onSaved, isExtended }: Pick<Props, 'onEnded' | 'onSaved' | 'isExtended'>) {
  const { data, failure, again } = useLastAnswer<TermsPage>(read, onEnded);
  const [day, setDay] = useState('');
  const [isOld, setOld] = useState(false);
  const online = useOnline();
  const sending = useSend(onEnded, ({ code }) => {
    if (code !== 'transition_refused') return false;
    setOld(true);
    setDay('');
    void again();
    return true;
  });
  if (!data)
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingCards /> : null;
  const save = async () => {
    setOld(false);
    const body = { day, seen: data.seen };
    const saved = await sending.send(body, (options) => endFreePeriod({ body, ...options }));
    if (saved) await onSaved(<Text id="freeUntilSaid" values={{ date: dayAndMonth(day) }} />, saved);
  };
  return (
    <Question
      text={<Text id="freeEndWhat" />}
      go={isExtended ? 'extendIt' : 'agreeAndAnnounce'}
      isBusy={sending.isBusy}
      failure={sending.failure}
      missing={day ? undefined : <Text id="chooseDay" />}
      onGo={save}
    >
      <Chips
        label={textOf('lastFreeDay')}
        choices={endsOf(data).map((value) => ({ value, words: dayAndMonth(value) }))}
        chosen={day}
        onChoose={setDay}
      />
      {isOld && (
        <Notice kind="error">
          <Text id="freeChangedMeanwhile" />
        </Notice>
      )}
    </Question>
  );
}
