import { type Conversations, readConversations, type StaffPerson } from '@nawaina/api-client';
import { createContext, useContext } from 'react';
import { type LastAnswer, useLastAnswer } from './use-last-answer.ts';

/** How often the panel looks for somebody who has written, in milliseconds. */
const LOOK_EVERY = 5_000;
const toConversations = (signal: AbortSignal, byItself: boolean) =>
  readConversations({ query: byItself ? { byItself: 'true' } : {}, signal });

/** Who has written to the team: counted in the menu, and listed on «المحادثات». Asked for once for both. */
export const useAskedConversations = (person: StaffPerson, onEnded: () => void): LastAnswer<Conversations> =>
  useLastAnswer<Conversations>(
    person.permissions.includes('answerPeople') ? toConversations : undefined,
    onEnded,
    LOOK_EVERY,
  );

const Asked = createContext<LastAnswer<Conversations>>({
  ...{ isLoading: false, isOfAnother: false, again: async () => {} },
});
export const ConversationsProvider = Asked.Provider;
export const useConversations = () => useContext(Asked);
