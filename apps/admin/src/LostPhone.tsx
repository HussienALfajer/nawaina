import { endCaptainPhone, endCustomerPhone } from '@nawaina/api-client';
import { Sheet, useOnline } from '@nawaina/web';
import { type ReactNode, useState } from 'react';
import { Question } from './Question.tsx';
import { Text } from './texts.ts';
import { useSend } from './use-send.ts';

type Props = {
  id: string;
  side: 'customer' | 'captain';
  /** What stands beside the button. */
  children?: ReactNode;
  say: (words: ReactNode) => void;
  onEnded: () => void;
};
/** «ضاع هاتفه»: whoever holds that phone is out at once, and the account stays as it is (AC-7). */
export function LostPhone({ id, side, children, say, onEnded }: Props) {
  const [isOpen, setOpen] = useState(false);
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const online = useOnline();
  const close = () => {
    forgetFailure();
    setOpen(false);
  };
  const save = async () => {
    const end = side === 'captain' ? endCaptainPhone : endCustomerPhone;
    const done = await send(['lost', id], (options) => end({ path: { id }, ...options }));
    if (done === undefined) return;
    say(<Text id="sessionEnded" />);
    close();
  };
  return (
    <div className="card roomy decision">
      <p>
        <Text id="phoneLostHint" />
      </p>
      <div className="actions">
        <button type="button" className="small-button plain" disabled={!online} onClick={() => setOpen(true)}>
          <Text id="phoneLostButton" />
        </button>
        {children}
      </div>
      <Sheet isOpen={isOpen} title={<Text id="phoneLost" />} onClose={close}>
        <Question
          text={<Text id={side === 'captain' ? 'captainPhoneLostWhat' : 'phoneLostWhat'} />}
          go="endTheSession"
          isDanger
          isBusy={isBusy}
          failure={failure}
          onGo={save}
        />
      </Sheet>
    </div>
  );
}
