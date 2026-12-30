import {
  type AgentSettings,
  type AgentSettingsChange,
  type CommissionTerms,
  changeAgentSettings,
  changeCommissionTerms,
  readAgentSettings,
  readCommissionTerms,
  type TermsPage,
  takeTermsBack,
} from '@nawaina/api-client';
import { amount, Button, dayAndMonth, digits, Notice, Sheet, shake, useOnline } from '@nawaina/web';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { FreePeriodSheet } from './FreePeriodSheet.tsx';
import { changesOf, lastFreeDay, Pair, Percent, Rate, rateIn, startOf, TERMS, TermValue } from './money.tsx';
import type { PageProps } from './pages.ts';
import { LoadingCards, NotOpened, NotRefreshed, Pill, useToast } from './parts.tsx';
import { Question } from './Question.tsx';
import { Section, SettingLine } from './SettingsPage.tsx';
import { Text, type TextId } from './texts.ts';
import { decimalOf, digitsOf } from './typed.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** Of the examples: one ride, a day of twelve, and one top-up. */
const FARE = 150_00;
const RIDES = 12;
const TOP_UP = 1_000_00;
/** Above it captains leave, as far as the research of December 2026 says. It warns and refuses nothing. */
const HIGH = 1_200;
const readAgents = (signal: AbortSignal) => readAgentSettings({ signal });
const readTerms = (signal: AbortSignal) => readCommissionTerms({ signal });

type Part = (typeof TERMS)[number];
type Typed = Partial<Record<Part | 'share' | 'most', string>>;
type Props = PageProps & { onChanged: () => Promise<void> };

/** What we take from a captain and what an agent keeps, and since when. Only the owner is here. */
export function CommissionTab({ onEnded, onChanged }: Props) {
  const agents = useLastAnswer<AgentSettings>(readAgents, onEnded);
  const terms = useLastAnswer<TermsPage>(readTerms, onEnded);
  const online = useOnline();
  const failure = terms.failure ?? agents.failure;
  const again = async () => {
    await Promise.all([agents.again(), terms.again()]);
  };
  if (!agents.data || !terms.data)
    return failure ? <NotOpened failure={failure} onRetry={again} /> : online ? <LoadingCards /> : null;
  return (
    <>
      <NotRefreshed failure={failure} onRetry={again} />
      <Settings
        first={{ agents: agents.data, terms: terms.data }}
        again={again}
        onEnded={onEnded}
        onChanged={onChanged}
      />
    </>
  );
}

const pounds = (typed: string | undefined, now: number) =>
  typed === undefined ? now : typed === '' ? undefined : Number(typed.replace(/,/g, '')) * 100;
const asPounds = (typed: string) => {
  const whole = digitsOf(typed, 6);
  return whole && digits(Number(whole) * 100);
};
/** As the server compares them, which decides. It only chooses the words before the answer is known. */
const costsMore = (one: CommissionTerms, than: CommissionTerms) =>
  TERMS.some((part) => (part === 'margin' ? one[part] < than[part] : one[part] > than[part]));

type SettingsProps = Props & {
  first: { agents: AgentSettings; terms: TermsPage };
  again: () => Promise<void>;
};
function Settings({ first, again, onEnded, onChanged }: SettingsProps) {
  const [agents, setAgents] = useState(first.agents);
  const [page, setPage] = useState(first.terms);
  useEffect(() => setAgents(first.agents), [first.agents]);
  useEffect(() => setPage(first.terms), [first.terms]);
  const [typed, setTyped] = useState<Typed>({});
  const [isOpen, setOpen] = useState<'review' | 'turn' | 'takeBack' | 'free'>();
  const [isOld, setOld] = useState(false);
  const [isNear, setNear] = useState(false);
  const { send, isBusy, failure, forgetFailure } = useSend(onEnded, ({ code }) => {
    if (code === 'terms_too_early' && isOpen === 'takeBack') setNear(true);
    else if (code === 'transition_refused') {
      setOld(true);
      void again();
    } else return false;
    return true;
  });
  const { say, toast } = useToast();
  const whole = useRef<HTMLDivElement>(null);

  // What was announced last is what a new change starts from.
  const base = page.announced.at(-1)?.terms ?? page.terms;
  const announced = changesOf(page.terms, page.announced);
  const { share: rate, topUpMax, topUpsOpen, hasBegun } = agents;
  const wanted = {
    rate:
      typed.rate === undefined
        ? base.rate
        : typed.rate === ''
          ? undefined
          : Math.round(Number(typed.rate) * 100),
    ...Object.fromEntries(TERMS.slice(1).map((part) => [part, pounds(typed[part], base[part])])),
  } as Record<Part, number | undefined>;
  const isWrong = (part: Part) => {
    const value = wanted[part];
    // A lone point is no number either.
    return (
      value === undefined ||
      Number.isNaN(value) ||
      value > (part === 'rate' ? page.limits.rate : page.limits.amount)
    );
  };
  // A number that is not one yet leaves the example as it is.
  const next = Object.fromEntries(
    TERMS.map((part) => [part, isWrong(part) ? base[part] : wanted[part]]),
  ) as CommissionTerms;
  const changed = TERMS.filter((part) => wanted[part] !== base[part]);
  const waits = costsMore(next, page.terms);

  const share = rateIn(typed.share ?? String(rate.value / 10));
  const most = pounds(typed.most, topUpMax.value) ?? 0;
  const isShareWrong = share === undefined || share < rate.least || share > rate.most;
  const isMostWrong = most < topUpMax.least || most > topUpMax.most || most % topUpMax.least !== 0;
  const change: AgentSettingsChange = {
    ...(share !== rate.value && { share: share ?? 0 }),
    ...(most !== topUpMax.value && { topUpMax: most }),
  };
  const hasAgents = Object.keys(change).length > 0;

  const close = () => {
    setOpen(undefined);
    setOld(false);
    setNear(false);
    forgetFailure();
  };
  const turn = async () => {
    const body = { topUpsOpen: !topUpsOpen };
    const saved = await send(body, (options) => changeAgentSettings({ body, ...options }));
    if (!saved) return;
    setAgents(saved);
    close();
    say(<Text id={body.topUpsOpen ? 'topUpsOpened' : 'topUpsClosed'} />);
    await onChanged();
  };
  const takeBack = async () => {
    setOld(false);
    const body = { seen: page.seen };
    const saved = await send({ takeBack: body }, (options) => takeTermsBack({ body, ...options }));
    if (!saved) return;
    setPage(saved);
    close();
    say(<Text id="tookItBack" />);
  };
  /** Two answers when it is about both. What is saved already is not sent again after a failure of the other. */
  const save = async () => {
    setOld(false);
    let isAnnounced = false;
    if (changed.length > 0) {
      const body = { ...next, seen: page.seen };
      const saved = await send(body, (options) => changeCommissionTerms({ body, ...options }));
      if (!saved) return;
      setPage(saved);
      setTyped(({ share: hisShare, most: atOnce }) => ({
        ...(hisShare !== undefined && { share: hisShare }),
        ...(atOnce !== undefined && { most: atOnce }),
      }));
      isAnnounced = waits;
    }
    if (hasAgents) {
      const saved = await send(change, (options) => changeAgentSettings({ body: change, ...options }));
      if (!saved) return;
      setAgents(saved);
      setTyped(({ share: _, most: __, ...rest }) => rest);
    }
    close();
    say(<Text id={isAnnounced ? 'announcedNow' : 'beginsNow'} />);
    await onChanged();
  };
  const review = () => {
    if (!changed.some(isWrong) && !isShareWrong && !isMostWrong) return setOpen('review');
    const wrong = whole.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    wrong?.focus();
    shake(wrong?.closest('.number-line'));
  };

  /** What counts today, where something else is announced. */
  const todayAndThen = (part: Part) => {
    const from = page.announced.find(({ terms }) => terms[part] === base[part])?.from;
    return from && page.terms[part] !== base[part] ? (
      <Text
        id="todayAndThen"
        values={{ old: <TermValue part={part} of={page.terms[part]} />, date: startOf(from) }}
      />
    ) : undefined;
  };
  const term = (part: Part, what?: TextId): ReactNode => (
    <SettingLine
      key={part}
      label={`term_${part}`}
      unit={part === 'rate' ? 'percent' : 'pounds'}
      below={todayAndThen(part) ?? (what && <Text id={what} />)}
      value={typed[part] ?? (part === 'rate' ? String(base.rate / 100) : digits(base[part]))}
      onChange={(value) =>
        setTyped({ ...typed, [part]: part === 'rate' ? decimalOf(value, 2) : asPounds(value) })
      }
      wrong={
        isWrong(part) && (
          <Text
            id="range"
            values={{
              least: 0,
              most: part === 'rate' ? page.limits.rate / 100 : digits(page.limits.amount),
            }}
          />
        )
      }
    />
  );
  const cut = (price: number) => Math.min(Math.floor((price * next.rate) / 10_000), next.capRide);
  const keeps = Math.floor((TOP_UP * (isShareWrong ? rate.value : (share ?? 0))) / 1000);
  const oldNotice = isOld && (
    <Notice kind="error">
      <Text id="termsChangedMeanwhile" />
    </Notice>
  );
  return (
    <>
      {announced.map(({ from, terms, before, changed: parts }) => (
        <Notice key={from} kind="information">
          <strong>
            <Text id="announcedChange" values={{ date: startOf(from) }} />
          </strong>{' '}
          {parts.map((part, at) => (
            <span key={part}>
              {at > 0 && '، '}
              <Text id={`term_${part}`} />{' '}
              <Text
                id="insteadOf"
                values={{
                  new: <TermValue part={part} of={terms[part]} />,
                  old: <TermValue part={part} of={before[part]} />,
                }}
              />
            </span>
          ))}
          . <Text id="announcedToAll" />
        </Notice>
      ))}
      {announced.length > 0 && (
        <button type="button" className="small-button" onClick={() => setOpen('takeBack')}>
          <Text id="takeItBack" />
        </button>
      )}
      <div className="sections" ref={whole}>
        <div className="column">
          <Section title="whatWeTake">
            {TERMS.map((part) => term(part, part === 'margin' ? 'marginWhat' : undefined))}
          </Section>
          <Section title="money_agents">
            <SettingLine
              label="shareOfEach"
              unit="percent"
              below={<Text id="shareOfEachWhat" />}
              value={typed.share ?? String(rate.value / 10)}
              onChange={(value) =>
                setTyped({ ...typed, share: decimalOf(value, 3).replace(/(\.\d)\d$/, '$1') })
              }
              wrong={
                isShareWrong && <Text id="range" values={{ least: rate.least / 10, most: rate.most / 10 }} />
              }
            />
            <SettingLine
              label="mostAtOnce"
              unit="pounds"
              value={typed.most ?? digits(topUpMax.value)}
              onChange={(value) => setTyped({ ...typed, most: asPounds(value) })}
              wrong={
                isMostWrong && (
                  <>
                    <Text
                      id="range"
                      values={{ least: digits(topUpMax.least), most: digits(topUpMax.most) }}
                    />{' '}
                    <Text id="smallestNote" />
                  </>
                )
              }
            />
          </Section>
        </div>
        <div className="column">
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
          <Section title="freePeriod">
            <Pill kind={page.isFree ? 'good' : 'info'}>
              {!page.isFree ? (
                <Text id="freeIsOver" />
              ) : page.freeUntil ? (
                <Text
                  id="freeUntilDay"
                  values={{ date: dayAndMonth(lastFreeDay(page.freeUntil), { withYear: true }) }}
                />
              ) : (
                <Text id="freeWithoutEnd" />
              )}
            </Pill>
            <p className="quiet">
              <Text
                id={!page.isFree ? 'freeIsOverWhat' : page.freeUntil ? 'freeUntilWhat' : 'freeWithoutEndWhat'}
              />
            </p>
            {page.isFree && (
              <button type="button" className="small-button" onClick={() => setOpen('free')}>
                <Text id={page.freeUntil ? 'extendIt' : 'setItsEnd'} />
              </button>
            )}
          </Section>
          <Section title="whatItMeans">
            <Pair name={<Text id="exampleFare" values={{ amount: amount(FARE) }} />}>
              {amount(FARE - cut(FARE))}
            </Pair>
            <Pair name={<Text id="exampleDay" values={{ amount: amount(FARE) }} />}>
              {amount(Math.min(cut(FARE) * RIDES, next.capDay))}
            </Pair>
            <Pair name={<Text id="exampleTopUp" values={{ amount: amount(TOP_UP) }} />}>
              {amount(TOP_UP - keeps)}
            </Pair>
            {next.rate > HIGH && (
              <Notice kind="warning">
                <Text id="tooHigh" values={{ rate: <Percent of={HIGH} /> }} />
              </Notice>
            )}
            <p className="quiet">
              <Text id="oldStayOld" />
            </p>
            <Button
              missing={changed.length === 0 && !hasAgents ? <Text id="nothingChanged" /> : undefined}
              onPress={review}
            >
              <Text id="review" />
            </Button>
          </Section>
        </div>
      </div>
      <Sheet
        isOpen={isOpen !== undefined && isOpen !== 'free'}
        title={
          <Text
            id={
              isOpen === 'review'
                ? 'agreeToChange'
                : isOpen === 'takeBack'
                  ? 'takeItBackTitle'
                  : topUpsOpen
                    ? 'closeTopUpsTitle'
                    : 'openTopUpsTitle'
            }
          />
        }
        onClose={close}
      >
        {isOpen === 'review' ? (
          <Question
            text={
              <>
                {changed.length > 0 && (
                  <>
                    <Text
                      id={waits ? 'captainsLater' : 'captainsNow'}
                      values={{ date: startOf(page.nextStart) }}
                    />{' '}
                  </>
                )}
                {hasAgents && <Text id="agentsFromNext" />}
              </>
            }
            go={changed.length > 0 && waits ? 'agreeAndAnnounce' : 'agreeIt'}
            isBusy={isBusy}
            failure={failure}
            missing={isOld ? <Text id="closeAndLook" /> : undefined}
            onGo={save}
          >
            <div className="card roomy">
              {changed.map((part) => (
                <Pair key={part} name={<Text id={`term_${part}`} />}>
                  <Text
                    id="insteadOf"
                    values={{
                      new: <TermValue part={part} of={next[part]} />,
                      old: <TermValue part={part} of={base[part]} />,
                    }}
                  />
                </Pair>
              ))}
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
            {oldNotice}
          </Question>
        ) : isOpen === 'takeBack' ? (
          <Question
            text={<Text id="takeItBackWhat" />}
            go="takeBack"
            isBusy={isBusy}
            failure={failure}
            missing={isOld || isNear ? <Text id="closeAndLook" /> : undefined}
            onGo={takeBack}
          >
            {oldNotice}
            {isNear && (
              <Notice kind="error">
                <Text id="tooNearToTakeBack" />
              </Notice>
            )}
          </Question>
        ) : isOpen === 'turn' ? (
          <Question
            text={<Text id={topUpsOpen ? 'closeTopUpsWhat' : 'openTopUpsWhat'} />}
            go={topUpsOpen ? 'closeTopUps' : 'openTopUps'}
            isDanger={topUpsOpen}
            isBusy={isBusy}
            failure={failure}
            onGo={turn}
          />
        ) : null}
      </Sheet>
      <FreePeriodSheet
        isOpen={isOpen === 'free'}
        isExtended={page.freeUntil !== null}
        onClose={close}
        onEnded={onEnded}
        onSaved={async (words, saved) => {
          setPage(saved);
          close();
          say(words);
          await onChanged();
        }}
      />
      {toast}
    </>
  );
}
