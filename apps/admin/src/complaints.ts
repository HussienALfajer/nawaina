import { type Complaints, readComplaints, type StaffPerson } from '@nawaina/api-client';
import { createContext, useContext } from 'react';
import { type LastAnswer, useLastAnswer } from './use-last-answer.ts';

/** Hours decide here and not seconds, but a new one is seen soon. In milliseconds. */
const LOOK_EVERY = 15_000;
const toComplaints = (signal: AbortSignal, byItself: boolean) =>
  readComplaints({ query: byItself ? { byItself: 'true' } : {}, signal });

/** What waits for a decision or a call: counted in the menu, and listed on «الشكاوى». Asked for once for both. */
export const useAskedComplaints = (person: StaffPerson, onEnded: () => void): LastAnswer<Complaints> =>
  useLastAnswer<Complaints>(
    person.permissions.includes('decideComplaints') ? toComplaints : undefined,
    onEnded,
    LOOK_EVERY,
  );

const Asked = createContext<LastAnswer<Complaints>>({
  ...{ isLoading: false, isOfAnother: false, again: async () => {} },
});
export const ComplaintsProvider = Asked.Provider;
export const useComplaints = () => useContext(Asked);
