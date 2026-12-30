import { type Decisions, readDecisions, type StaffPerson } from '@nawaina/api-client';
import { createContext, useContext } from 'react';
import { type LastAnswer, useLastAnswer } from './use-last-answer.ts';

/** How often the menu looks for something new to decide, in milliseconds. */
const LOOK_EVERY = 30_000;
const toDecisions = (signal: AbortSignal, byItself: boolean) =>
  readDecisions({ query: byItself ? { byItself: 'true' } : {}, signal });

export const seesDecisions = ({ permissions }: StaffPerson) =>
  permissions.includes('correctBalances') || permissions.includes('changeMoney');

/** What waits for somebody of the team: counted in the menu, and listed in «تنتظر قرارك». Asked for once for both. */
export const useAskedDecisions = (person: StaffPerson, onEnded: () => void): LastAnswer<Decisions> =>
  useLastAnswer<Decisions>(seesDecisions(person) ? toDecisions : undefined, onEnded, LOOK_EVERY);

const Asked = createContext<LastAnswer<Decisions>>({
  ...{ isLoading: false, isOfAnother: false, again: async () => {} },
});
export const DecisionsProvider = Asked.Provider;
export const useDecisions = () => useContext(Asked);
export const countOf = ({ data }: LastAnswer<Decisions>) =>
  data ? data.corrections.length + data.reports.length : 0;
