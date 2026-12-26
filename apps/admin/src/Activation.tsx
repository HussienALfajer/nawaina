import {
  type OpenedStaffAccount,
  type OpenedStaffLink,
  openStaffAccount,
  openStaffLink,
  type StaffPerson,
} from '@nawaina/api-client';
import { Button, Icon, Loading, Nothing, Notice, textOf as sharedTextOf, useOnline } from '@nawaina/web';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { encode } from 'uqr';
import { Entrance } from './Entrance.tsx';
import { askAgain, CodeField, isWholeCode, onEnter, PasswordField } from './fields.tsx';
import { ask, type Failure, failureText, hasFailed } from './request.tsx';
import { Text, textOf } from './texts.ts';
import { useBusy, useIntention } from './use-intention.ts';

/** As the server counts. */
const SHORTEST_PASSWORD = 12;
const lengthOf = (password: string) => [...password.normalize('NFC')].length;

type Props = {
  /** The secret part of the link, which the address no longer shows. */
  token: string;
  onIn: (person: StaffPerson) => void;
  /** To the sign-in, for a link that does not work. */
  onLeave: () => void;
};

/** Behind the link of `pnpm staff:add`: a password, the phone, and the paper codes of an owner. */
export function Activation({ token, onIn, onLeave }: Props) {
  const [link, setLink] = useState<OpenedStaffLink | Failure>();
  const [account, setAccount] = useState<OpenedStaffAccount>();

  const open = useCallback(async () => {
    setLink(undefined);
    setLink(await ask((signal) => openStaffLink({ body: { token }, signal })));
  }, [token]);
  useEffect(() => {
    open();
  }, [open]);

  const opened = (answer: OpenedStaffAccount) => {
    if (answer.paperCodes.length > 0) setAccount(answer);
    else onIn(answer.person);
  };

  return (
    <Entrance>
      {account ? (
        <PaperCodes codes={account.paperCodes} onKept={() => onIn(account.person)} />
      ) : !link ? (
        <Loading>{sharedTextOf('loading')}</Loading>
      ) : !hasFailed(link) ? (
        <AccountForm link={link} token={token} onOpened={opened} onFailed={setLink} />
      ) : link.problem?.code === 'link_gone' ? (
        <Nothing
          picture={<Icon name="warning" />}
          title={<Text id="linkGone" />}
          text={<Text id="linkGoneWhat" />}
        >
          <Button kind="secondary" onPress={onLeave}>
            <Text id="toSignIn" />
          </Button>
        </Nothing>
      ) : (
        <Nothing picture={<Icon name="warning" />} title={<Text id="notOpened" />} text={failureText(link)}>
          <Button onPress={open}>{sharedTextOf('retry')}</Button>
        </Nothing>
      )}
    </Entrance>
  );
}

type Form = {
  link: OpenedStaffLink;
  token: string;
  onOpened: (account: OpenedStaffAccount) => void;
  onFailed: (failure: Failure) => void;
};

function AccountForm({ link, token, onOpened, onFailed }: Form) {
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const { isBusy, begin, end } = useBusy();
  const [failure, setFailure] = useState<Failure>();
  const online = useOnline();
  const intention = useIntention();
  const form = useRef<HTMLFormElement>(null);

  const isWrong = failure?.problem?.code === 'code_wrong';
  useEffect(() => {
    if (isWrong && failure) askAgain(form.current);
  }, [failure, isWrong]);

  const missing: ReactNode =
    lengthOf(password) < SHORTEST_PASSWORD ? (
      <Text id="needsLongPassword" />
    ) : !isWholeCode(code) ? (
      <Text id="needsCode" />
    ) : undefined;

  const send = async () => {
    if (missing || !online || !begin()) return;
    setFailure(undefined);
    const body = { token, password, code };
    // Without the code, which has changed by the time somebody tries again. With another key the account
    // that was opened meanwhile would only say that the link is gone, and nobody would see the paper codes.
    const headers = { 'Idempotency-Key': intention.keyFor({ token, password }) };
    const answer = await ask((signal) => openStaffAccount({ body, headers, signal }));
    if (!hasFailed(answer)) return onOpened(answer);
    if (answer.problem?.code === 'link_gone') return onFailed(answer);
    end();
    setFailure(answer);
    if (answer.problem?.code === 'code_wrong') {
      intention.answered();
      setCode('');
    }
  };

  return (
    <form ref={form} onKeyDown={onEnter(send)} onSubmit={(event) => event.preventDefault()} noValidate>
      <div>
        <h1>
          <Text id="welcome" values={{ name: link.name }} />
        </h1>
        <p className="quiet">
          <Text id="welcomeWhat" />
        </p>
      </div>
      {/* For the password manager, which otherwise keeps a password without a name. */}
      <input type="email" autoComplete="username" value={link.email} readOnly hidden />
      <PasswordField
        isNew
        value={password}
        onChange={setPassword}
        isWrong={false}
        below={<Text id="choosePassword" />}
      />
      <section className="phone-link">
        <h2>
          <Text id="connectPhone" />
        </h2>
        <p>
          <Text id="connectPhoneWhat" />
        </p>
        <QrCode text={link.phoneAddress} />
        <p>
          <Text id="byHand" />{' '}
          <span className="code" data-testid="secret">
            {link.secret.match(/.{1,4}/g)?.map((four) => (
              <span key={four}>{four} </span>
            ))}
          </span>
        </p>
        <a className="on-this-phone" href={link.phoneAddress}>
          <Text id="onThisPhone" />
        </a>
      </section>
      {failure && (
        <Notice kind="error">{isWrong ? <Text id="codeWrong" titled /> : failureText(failure)}</Notice>
      )}
      <CodeField
        value={code}
        onChange={(typed) => {
          setFailure(undefined);
          setCode(typed);
        }}
        isWrong={isWrong}
      />
      <Button busy={isBusy} offline={!online} missing={missing} onPress={send}>
        <Text id="openAccount" />
      </Button>
    </form>
  );
}

/** Dark on white by night too: many cameras do not read it the other way round. */
function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { size, data } = encode(text, { border: 3 });
    const dark = data.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${x} ${y}h1v1h-1z`] : [])));
    return { size, path: dark.join('') };
  }, [text]);
  return (
    <svg className="qr-code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={textOf('qrCode')}>
      <path d={path} shapeRendering="crispEdges" />
    </svg>
  );
}

function PaperCodes({ codes, onKept }: { codes: string[]; onKept: () => void }) {
  const [copied, setCopied] = useState<boolean>();
  const [isDownloaded, setDownloaded] = useState(false);
  const shown = codes.map((code) => code.replace(/(.{5})(?=.)/, '$1 '));
  const isKept = useRef(false);
  useEffect(() => {
    // Nobody can show them a second time, so the browser asks before the page is closed.
    const stay = (event: BeforeUnloadEvent) => {
      if (!isKept.current) event.preventDefault();
    };
    addEventListener('beforeunload', stay);
    return () => removeEventListener('beforeunload', stay);
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown.join('\n'));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  // Made here: the codes are not asked for again. Without the e-mail, so that a file that is found
  // does not say whose codes they are.
  const download = () => {
    const words = [textOf('codesFile'), '', ...shown, ''].join('\r\n');
    const address = URL.createObjectURL(new Blob(['\ufeff', words], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = address;
    link.download = 'nawaina-paper-codes.txt';
    link.click();
    // Not at once: some browsers begin to read it only later.
    setTimeout(() => URL.revokeObjectURL(address), 60_000);
    setDownloaded(true);
  };
  return (
    <section className="paper">
      <h1>
        <Text id="paperCodes" />
      </h1>
      <Notice kind="warning">
        <Text id="paperCodesWhat" titled />
      </Notice>
      <ol data-testid="paper-codes">
        {shown.map((code) => (
          <li key={code} dir="ltr">
            {code}
          </li>
        ))}
      </ol>
      <div className="paper-tools">
        <button type="button" onClick={copy}>
          <Icon name={copied ? 'check' : 'copy'} />
          <span aria-live="polite">
            <Text id={copied ? 'codesCopied' : copied === false ? 'codesNotCopied' : 'copyCodes'} />
          </span>
        </button>
        <button type="button" onClick={download}>
          <Icon name={isDownloaded ? 'check' : 'download'} />
          <span aria-live="polite">
            <Text id={isDownloaded ? 'codesDownloaded' : 'downloadCodes'} />
          </span>
        </button>
      </div>
      <p className="quiet">
        <Text id="paperCodesWhere" />
      </p>
      <Button
        onPress={() => {
          isKept.current = true;
          onKept();
        }}
      >
        <Text id="codesKept" />
      </Button>
    </section>
  );
}
