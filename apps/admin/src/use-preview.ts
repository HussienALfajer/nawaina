import { useOnline } from '@nawaina/web';
import { useEffect, useRef, useState } from 'react';
import { ask, type Failure, hasFailed } from './request.tsx';

type Send<Preview> = Parameters<typeof ask<Preview>>[0];

/**
 * Asks the server what a draft would mean, a moment after the last change. While `isFresh` is false the
 * preview is still the one of an earlier draft.
 */
export function usePreview<Body, Preview>(
  body: Body | undefined,
  make: (body: Body) => Send<Preview>,
  onEnded: () => void,
) {
  const [state, setState] = useState<{ about: string; preview?: Preview; failure?: Failure }>();
  const [attempt, setAttempt] = useState(0);
  const online = useOnline();
  const latest = useRef(make);
  latest.current = make;
  const about = JSON.stringify(body);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` asks the same once more
  useEffect(() => {
    if (!about || !online) return;
    let isOld = false;
    const timer = setTimeout(async () => {
      const answer = await ask<Preview>(latest.current(JSON.parse(about) as Body));
      if (isOld) return;
      if (!hasFailed(answer)) setState({ about, preview: answer });
      else if (answer.problem?.code === 'signed_out') onEnded();
      else setState((last) => ({ ...last, about, failure: answer }));
    }, 250);
    return () => {
      isOld = true;
      clearTimeout(timer);
    };
  }, [about, online, onEnded, attempt]);
  return {
    preview: state?.preview,
    // Of an earlier draft it says nothing about this one.
    failure: state?.about === about ? state?.failure : undefined,
    isFresh: state?.about === about && !state?.failure,
    again: () => {
      setState((last) => last?.preview && { about: '', preview: last.preview });
      setAttempt((before) => before + 1);
    },
  };
}
