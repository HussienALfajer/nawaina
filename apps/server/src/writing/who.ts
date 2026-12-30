import { ProblemError } from '../http/problem.ts';
import { notACaptain, type PhoneSessions } from '../phone/sessions.ts';
import { noChat } from './chats.ts';

export type PhonePerson = { id: string; side: 'customer' | 'captain' };

/** A customer or a captain, also one who is suspended. Applicants have a page of their own for the team. */
export async function whoAsks(sessions: PhoneSessions, token: string | undefined): Promise<PhonePerson> {
  const { id, app } = await sessions.use(token);
  if (app === 'applicant') throw notACaptain('This application is not decided');
  return { id, side: app };
}

/** The same about one ride: whoever was signed out hears what every stranger hears, like everywhere (AC-18 of S-012). */
export async function whoAsksAboutARide(sessions: PhoneSessions, token: string | undefined) {
  try {
    return await whoAsks(sessions, token);
  } catch (error) {
    if (token && error instanceof ProblemError && error.code === 'signed_out') throw noChat();
    throw error;
  }
}
