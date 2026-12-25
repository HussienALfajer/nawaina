import { Button } from './Button.tsx';
import type { WebApplication } from './connection.ts';
import { Notice, type NoticeKind } from './Notice.tsx';
import { syrianTime } from './syrian-time.ts';
import { Text } from './Text.tsx';
import { type State, useConnectionCheck } from './use-connection-check.ts';

const KINDS: Record<State['kind'], NoticeKind> = {
  new: 'information',
  waiting: 'information',
  slow: 'information',
  saved: 'success',
  // Not "offline": it also means that the server is down.
  notReachable: 'error',
  databaseDown: 'error',
  unexpected: 'error',
};

/** Scaffolding: the first slice of M1.1 removes this screen (docs/backlog.md). */
export function ConnectionCheck({ app }: { app: WebApplication }) {
  const { state, isRetry, send } = useConnectionCheck(app);

  return (
    <main>
      <p className="app-name">
        <Text id={app} />
      </p>
      <h1>
        <Text id="title" />
      </h1>
      <div className="notice-place">
        <Notice kind={KINDS[state.kind]}>
          <Status state={state} />
        </Notice>
      </div>
      {/* The hook sends once, however often it is pressed. */}
      <Button busy={state.kind === 'waiting' || state.kind === 'slow'} onPress={send}>
        <Text id={isRetry ? 'retry' : 'try'} />
      </Button>
    </main>
  );
}

function Status({ state }: { state: State }) {
  switch (state.kind) {
    case 'saved':
      return <Text id="saved" values={{ number: state.number, time: syrianTime(state.receivedAt) }} titled />;
    case 'unexpected':
      return <Text id="unexpected" values={{ code: <span className="code">{state.code}</span> }} titled />;
    default:
      return <Text id={state.kind} titled />;
  }
}
