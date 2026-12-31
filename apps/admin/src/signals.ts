import { readSignals, type Signals, type StaffPerson } from '@nawaina/api-client';
import { createContext, useContext } from 'react';
import { type LastAnswer, useLastAnswer } from './use-last-answer.ts';

/** The server looks for them a few times in an hour. In milliseconds. */
const LOOK_EVERY = 30_000;
const toSignals = (signal: AbortSignal, byItself: boolean) =>
  readSignals({ query: byItself ? { byItself: 'true' } : {}, signal });

/** What the server noticed: counted in the menu, and listed on «الإشارات». Asked for once for both. */
export const useAskedSignals = (person: StaffPerson, onEnded: () => void): LastAnswer<Signals> =>
  useLastAnswer<Signals>(
    person.permissions.includes('readSignals') ? toSignals : undefined,
    onEnded,
    LOOK_EVERY,
  );

const Asked = createContext<LastAnswer<Signals>>({
  ...{ isLoading: false, isOfAnother: false, again: async () => {} },
});
export const SignalsProvider = Asked.Provider;
export const useSignals = () => useContext(Asked);
