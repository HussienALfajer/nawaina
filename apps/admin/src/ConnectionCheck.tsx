import { syrianTime } from './syrian-time.ts';
import { Text } from './Text.tsx';
import { type State, useConnectionCheck } from './use-connection-check.ts';

/** Scaffolding: the first slice of M1.1 removes this screen (docs/backlog.md). */
export function ConnectionCheck() {
  const { state, isRetry, send } = useConnectionCheck();
  const busy = state.kind === 'waiting' || state.kind === 'slow';
  const failed = !busy && state.kind !== 'new' && state.kind !== 'saved';

  return (
    <main>
      <p className="app-name">
        <Text id="appName" />
      </p>
      <h1>
        <Text id="title" />
      </h1>
      <p className="status" data-kind={failed ? 'failed' : state.kind} role="status">
        <Status state={state} />
      </p>
      {/* Not `disabled`: that would take the keyboard's place on the page away. The hook sends once. */}
      <button type="button" aria-disabled={busy} onClick={send}>
        {busy && <span className="spinner" aria-hidden="true" />}
        <Text id={isRetry ? 'retry' : 'try'} />
      </button>
    </main>
  );
}

function Status({ state }: { state: State }) {
  switch (state.kind) {
    case 'saved':
      return <Text id="saved" values={{ number: state.number, time: syrianTime(state.receivedAt) }} />;
    case 'unexpected':
      return <Text id="unexpected" values={{ code: <span className="code">{state.code}</span> }} />;
    default:
      return <Text id={state.kind} />;
  }
}
