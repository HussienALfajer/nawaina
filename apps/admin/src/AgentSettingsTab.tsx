import {
  type AgentSettings,
  type AgentSettingsChange,
  changeAgentSettings,
  readAgentSettings,
} from '@nawaina/api-client';
import { amount, Button, digits, Notice, Sheet, shake, useOnline } from '@nawaina/web';
import { useEffect, useRef, useState } from 'react';
import { Pair, Rate, rateIn } from './money.tsx';
import type { PageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, Pill, useToast } from './parts.tsx';
import { Question } from './Question.tsx';
import { failureText } from './request.tsx';
import { Section, SettingLine } from './SettingsPage.tsx';
import { Text } from './texts.ts';
import { decimalOf, digitsOf } from './typed.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

const EXAMPLE = 1_000_00;
const read = (signal: AbortSignal) => readAgentSettings({ signal });
type Props = PageProps & { onChanged: () => Promise<void> };

/** What an agent gets and how much is taken at once, and whether captains can top up at all. Only the owner is here. */
export function AgentSettingsTab({ onEnded, onChanged }: Props) {
  const { data, failure, again } = useLastAnswer<AgentSettings>(read, onEnded);
  const online = useOnline();
  if (!data)
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingCards /> : null;
  return (
    <>
      <NotRefreshed failure={failure} onRetry={again} />
      <Settings first={data} onEnded={onEnded} onChanged={onChanged} />
    </>
  );
}

function Settings({ first, onEnded, onChanged }: Props & { first: AgentSettings }) {
  const [settings, setSettings] = useState(first);
  useEffect(() => setSettings(first), [first]);
  const [typed, setTyped] = useState<{ share?: string; most?: string }>({});
  const [isOpen, setOpen] = useState<'review' | 'turn'>();
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded);
  const { say, toast } = useToast();
  const page = useRef<HTMLDivElement>(null);
  const { share: rate, topUpMax, topUpsOpen, hasBegun } = settings;

  const share = rateIn(typed.share ?? String(rate.value / 10));
  const most = Number((typed.most ?? digits(topUpMax.value)).replace(/,/g, '')) * 100;
  const isShareWrong = share === undefined || share < rate.least || share > rate.most;
  const isMostWrong = most < topUpMax.least || most > topUpMax.most || most % topUpMax.least !== 0;
  const change: AgentSettingsChange = {
    ...(share !== rate.value && { share: share ?? 0 }),
    ...(most !== topUpMax.value && { topUpMax: most }),
  };
  const close = () => {
    setOpen(undefined);
    forgetFailure();
  };
  const save = async (body: AgentSettingsChange) => {
    const saved = await send(body, (options) => changeAgentSettings({ body, ...options }));
    if (!saved) return;
    setSettings(saved);
    close();
    if (body.topUpsOpen === undefined) setTyped({});
    say(
      <Text
        id={body.topUpsOpen === undefined ? 'beginsNow' : body.topUpsOpen ? 'topUpsOpened' : 'topUpsClosed'}
      />,
    );
    await onChanged();
  };
  const review = () => {
    if (!isShareWrong && !isMostWrong) return setOpen('review');
    const wrong = page.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    wrong?.focus();
    shake(wrong?.closest('.number-line'));
  };
  const keeps = Math.floor((EXAMPLE * (isShareWrong ? rate.value : (share ?? 0))) / 1000);
  return (
    <div className="sections" ref={page}>
      <Section title="money_agents">
        <SettingLine
          label="shareOfEach"
          unit="percent"
          below={<Text id="shareOfEachWhat" />}
          value={typed.share ?? String(rate.value / 10)}
          onChange={(value) => setTyped({ ...typed, share: decimalOf(value, 3).replace(/(\.\d)\d$/, '$1') })}
          wrong={
            isShareWrong && <Text id="range" values={{ least: rate.least / 10, most: rate.most / 10 }} />
          }
        />
        <SettingLine
          label="mostAtOnce"
          unit="pounds"
          value={typed.most ?? digits(topUpMax.value)}
          onChange={(value) => {
            const whole = digitsOf(value, 6);
            setTyped({ ...typed, most: whole && digits(Number(whole) * 100) });
          }}
          wrong={
            isMostWrong && (
              <>
                <Text id="range" values={{ least: digits(topUpMax.least), most: digits(topUpMax.most) }} />{' '}
                <Text id="smallestNote" />
              </>
            )
          }
        />
        <Pair name={<Text id="exampleTopUp" values={{ amount: amount(EXAMPLE) }} />}>
          {amount(EXAMPLE - keeps)}
        </Pair>
        <Button
          missing={Object.keys(change).length === 0 ? <Text id="nothingChanged" /> : undefined}
          onPress={review}
        >
          <Text id="review" />
        </Button>
      </Section>
      <Section title="topUpsAtAgents">
        <Pill kind={topUpsOpen ? 'good' : 'info'}>
          <Text id={topUpsOpen ? 'isOpen' : hasBegun ? 'isClosed' : 'notBegun'} />
        </Pill>
        <p className="quiet">
          <Text id={topUpsOpen ? 'isOpenWhat' : 'isClosedWhat'} />
        </p>
        <button
          type="button"
          className={`small-button ${topUpsOpen ? 'danger' : ''}`.trim()}
          onClick={() => setOpen('turn')}
        >
          <Text id={topUpsOpen ? 'closeTopUps' : 'openTopUps'} />
        </button>
      </Section>
      <Sheet
        isOpen={isOpen !== undefined}
        title={
          <Text
            id={isOpen === 'review' ? 'agreeToChange' : topUpsOpen ? 'closeTopUpsTitle' : 'openTopUpsTitle'}
          />
        }
        onClose={close}
      >
        {isOpen === 'review' ? (
          <Question
            text={<Text id="agentsFromNext" />}
            go="agreeIt"
            isBusy={isBusy}
            failure={failure}
            onGo={() => save(change)}
          >
            <div className="card roomy">
              {change.share !== undefined && (
                <Pair name={<Text id="shareOfEach" />}>
                  <Text
                    id="insteadOf"
                    values={{ new: <Rate of={change.share} />, old: <Rate of={rate.value} /> }}
                  />
                </Pair>
              )}
              {change.topUpMax !== undefined && (
                <Pair name={<Text id="mostAtOnce" />}>
                  <Text
                    id="insteadOf"
                    values={{ new: amount(change.topUpMax), old: amount(topUpMax.value) }}
                  />
                </Pair>
              )}
            </div>
          </Question>
        ) : isOpen === 'turn' ? (
          <>
            <Question
              text={<Text id={topUpsOpen ? 'closeTopUpsWhat' : 'openTopUpsWhat'} />}
              go={topUpsOpen ? 'closeTopUps' : 'openTopUps'}
              isDanger={topUpsOpen}
              isBusy={isBusy}
              failure={failure}
              onGo={() => save({ topUpsOpen: !topUpsOpen })}
            />
          </>
        ) : null}
      </Sheet>
      {failure && isOpen === undefined && <Notice kind="error">{failureText(failure)}</Notice>}
      {toast}
    </div>
  );
}
