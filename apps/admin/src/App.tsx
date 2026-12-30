import { endStaffSession, getStaffSession, type StaffPerson } from '@nawaina/api-client';
import { Button, Icon, Loading, Nothing, textOf as sharedTextOf, useBusy, useIntention } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Activation } from './Activation.tsx';
import { goTo, useAddress } from './address.ts';
import { leaveEntrance } from './Entrance.tsx';
import { Frame } from './Frame.tsx';
import { forgetKept } from './kept.ts';
import { linkToken } from './link-token.ts';
import { useRefused } from './refused.ts';
import { ask, type Failure, failureText, hasFailed } from './request.tsx';
import { SignIn } from './SignIn.tsx';
import { Text } from './texts.ts';

type State =
  | { at: 'opening' }
  | { at: 'link'; token: string }
  | { at: 'outside'; hasEnded: boolean }
  | { at: 'inside'; person: StaffPerson }
  | { at: 'failed'; failure: Failure };

/** Who is there decides what is seen. The address stays, so that whoever signs in returns to its page. */
export function App() {
  const [state, setState] = useState<State>(() => {
    const token = linkToken.read();
    return token ? { at: 'link', token } : { at: 'opening' };
  });
  const [problem, setProblem] = useState<ReactNode>();
  const intention = useIntention();
  const leaving = useBusy();
  /** Who was inside last. */
  const last = useRef<string>(undefined);

  const look = useCallback(async () => {
    setState({ at: 'opening' });
    const answer = await ask((signal) => getStaffSession({ signal }));
    if (!hasFailed(answer)) {
      last.current = answer.id;
      setState({ at: 'inside', person: answer });
    } else if (answer.problem?.code === 'signed_out') {
      setState({ at: 'outside', hasEnded: answer.problem.reason !== undefined });
    } else setState({ at: 'failed', failure: answer });
  }, []);
  // Once, when the page opens without a link.
  useEffect(() => {
    if (!linkToken.read()) look();
  }, [look]);

  /** Between the press on «تسجيل الخروج» and its answer. */
  const isLeaving = useRef(false);
  const ended = useCallback(() => {
    // An open page also asks by itself. Whoever is signing out knows why that is refused.
    if (isLeaving.current) return;
    setState((now) => (now.at === 'outside' ? now : { at: 'outside', hasEnded: true }));
  }, []);
  /** Asks again who is there and what they may do, while the page stays (AC-16). */
  const lookAgain = useCallback(async () => {
    const answer = await ask((signal) => getStaffSession({ signal }));
    if (hasFailed(answer)) {
      if (answer.problem?.code === 'signed_out') ended();
      return;
    }
    setState((now) => {
      const isSame = now.at !== 'inside' || JSON.stringify(now.person) === JSON.stringify(answer);
      return isSame ? now : { at: 'inside', person: answer };
    });
  }, [ended]);
  useRefused(lookAgain);
  const { pathname } = useAddress();
  const seen = useRef(pathname);
  useEffect(() => {
    if (seen.current === pathname) return;
    seen.current = pathname;
    if (state.at === 'inside') lookAgain();
  }, [pathname, state.at, lookAgain]);
  const enter = async (person: StaffPerson) => {
    // What somebody else began to type on this computer is not for the next person.
    if (last.current !== person.id) forgetKept();
    last.current = person.id;
    linkToken.forget();
    await leaveEntrance();
    setProblem(undefined);
    setState({ at: 'inside', person });
  };
  const leave = async () => {
    if (!leaving.begin()) return;
    setProblem(undefined);
    const headers = { 'Idempotency-Key': intention.keyFor('leave') };
    isLeaving.current = true;
    const answer = await ask((signal) => endStaffSession({ headers, signal }));
    isLeaving.current = false;
    leaving.end();
    // Whoever still is inside must not believe that they left.
    if (hasFailed(answer)) return setProblem(failureText(answer));
    intention.answered();
    forgetKept();
    goTo('/', { instead: true });
    setState({ at: 'outside', hasEnded: false });
  };

  switch (state.at) {
    case 'opening':
      return (
        <div className="alone">
          <Loading>{sharedTextOf('loading')}</Loading>
        </div>
      );
    case 'link':
      return (
        <Activation
          token={state.token}
          onIn={enter}
          onLeave={() => {
            linkToken.forget();
            look();
          }}
        />
      );
    case 'outside':
      return <SignIn hasEnded={state.hasEnded} onIn={enter} />;
    case 'inside':
      return (
        <Frame
          person={state.person}
          onLeave={leave}
          isLeaving={leaving.isBusy}
          problem={problem}
          onEnded={ended}
        />
      );
    case 'failed':
      return (
        <div className="alone">
          <Nothing
            picture={<Icon name="warning" />}
            title={<Text id="notOpened" />}
            text={failureText(state.failure)}
          >
            <Button onPress={look}>{sharedTextOf('retry')}</Button>
          </Nothing>
        </div>
      );
  }
}
