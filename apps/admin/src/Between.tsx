import type { AlarmChat, readAlarmChat } from '@nawaina/api-client';
import { Notice, syrianDate, syrianDay, syrianTime, useOnline } from '@nawaina/web';
import { useState } from 'react';
import { failureText } from './request.tsx';
import { Text } from './texts.ts';
import { type Options, useSend } from './use-send.ts';

type Props = {
  /** The first names of the two. */
  names: Record<'customer' | 'captain', string>;
  /** Asks the server, which writes a line into the log. */
  read: (options: Options) => ReturnType<typeof readAlarmChat>;
  onEnded: () => void;
};
/** What the two wrote to each other. Only a press opens it, because each time is written into the log (AC-3 of S-024). */
export function Between({ names, read, onEnded }: Props) {
  const { send, isBusy, failure } = useSend(onEnded);
  const online = useOnline();
  const [opened, setOpened] = useState<{ chat: AlarmChat; times: number }>();
  const times = opened?.times ?? 0;
  const open = async () => {
    // Every press is a look of its own.
    const chat = await send({ times }, read);
    if (chat) setOpened({ chat, times: times + 1 });
  };
  const messages = opened?.chat.messages ?? [];
  const today = syrianDate(new Date());
  return (
    <section className="ride-section" aria-labelledby="between-them">
      <h2 id="between-them">
        <Text id="chatBetween" />
      </h2>
      <div className="card roomy between">
        {messages.length > 0 && (
          <div className="talk">
            {messages.map(({ number, by, text, sentAt }) => {
              const at = new Date(sentAt);
              return (
                <p key={number} className="bubble" data-by={by === 'customer' ? 'team' : 'person'}>
                  <b>{names[by]}</b>
                  <span dir="auto">{text}</span>
                  <time>
                    {syrianDate(at) !== today && `${syrianDay(at)} `}
                    {syrianTime(at)}
                  </time>
                </p>
              );
            })}
          </div>
        )}
        {opened && messages.length === 0 && (
          <p>
            <Text id="wroteNothing" />
          </p>
        )}
        {failure && <Notice kind="error">{failureText(failure)}</Notice>}
        <div className="between-foot">
          <button
            type="button"
            className="small-button plain"
            disabled={!online || isBusy}
            aria-busy={isBusy}
            onClick={open}
          >
            <Text id={opened ? 'readChatAgain' : 'openChat'} />
          </button>
          <small className="quiet">
            <Text id="chatIsLogged" />
          </small>
        </div>
      </div>
    </section>
  );
}
