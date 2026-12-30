import {
  type Answer,
  type Failure,
  hasFailed,
  type Sent,
  ask as sharedAsk,
  failureText as sharedFailureText,
} from '@nawaina/web';
import type { ReactNode } from 'react';
import { sayRefused } from './refused.ts';
import { Text } from './texts.ts';

export { type Failure, hasFailed, isOurMistake } from '@nawaina/web';

/** Pictures of papers, over a slow line. */
export const GIVE_UP_ON_PICTURES_AFTER_MS = 60_000;

/** Sends one request, and tells the whole panel when the owner has taken a permission away meanwhile. */
export async function ask<Data>(
  send: (signal: AbortSignal) => Sent<Data>,
  giveUpAfter?: number,
): Promise<Answer<Data>> {
  const answer = await sharedAsk(send, giveUpAfter);
  if (hasFailed(answer) && answer.problem?.code === 'not_allowed') sayRefused();
  return answer;
}

/** For a failure that no place on the screen explains better. */
export const failureText = (failure: Failure): ReactNode => {
  switch (failure.problem?.code) {
    case 'picture_too_large':
      return <Text id="pictureTooLarge" />;
    case 'picture_unreadable':
      return <Text id="pictureUnreadable" />;
    case 'not_allowed':
      return <Text id="notAllowedNow" titled />;
    default:
      return sharedFailureText(failure);
  }
};
