import { type AdminRide, readRide, showNumber, writePassedOn } from '@nawaina/api-client';
import {
  amount,
  Button,
  CURRENCY,
  digits,
  Icon,
  Nothing,
  Notice,
  Sheet,
  syrianDay,
  syrianTime,
  timeAgo,
  useOnline,
} from '@nawaina/web';
import { CityMap, type Point } from '@nawaina/web/map';
import { type ReactNode, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { goTo } from './address.ts';
import { CancelForCustomer } from './CancelForCustomer.tsx';
import { GiveCommissionBack } from './correcting.tsx';
import { useNames } from './names.ts';
import type { OnePageProps } from './pages.ts';
import {
  Avatar,
  LoadingCards,
  NotOpened,
  NotRefreshed,
  OfflineBar,
  PhoneNumber,
  useToast,
} from './parts.tsx';
import { PenaltyState } from './penalties.tsx';
import { Question } from './Question.tsx';
import { failureText } from './request.tsx';
import { AGAIN_AFTER, counted, inPounds, isFree, isRunning, placeName, RideState } from './rides.tsx';
import { isText, Text, type TextId, textOf } from './texts.ts';
import { useLastAnswer } from './use-last-answer.ts';
import { useSend } from './use-send.ts';

/** One ride: where it stands, on the map, how its price came about, and everything that happened (AC-20). */
export function RidePage({ id, person, onTitle, onEnded }: OnePageProps) {
  const send = useCallback(
    (signal: AbortSignal, byItself: boolean) =>
      readRide({ path: { id }, query: byItself ? { byItself: 'true' } : {}, signal }),
    [id],
  );
  const { data, at, failure, again } = useLastAnswer<AdminRide>(send, onEnded, AGAIN_AFTER);
  const online = useOnline();
  const number = data?.number;
  useEffect(() => {
    if (number) onTitle(textOf('rideNumbered', { number }));
  }, [number, onTitle]);

  return (
    <>
      <OfflineBar at={at} />
      {data ? (
        <>
          <NotRefreshed failure={failure} onRetry={again} />
          <Ride
            ride={data}
            mayCorrect={person.permissions.includes('correctBalances')}
            {...{ person, again, onEnded }}
          />
        </>
      ) : failure?.problem?.code === 'not_found' ? (
        <div className="card">
          <Nothing
            picture={<Icon name="rides" />}
            title={<Text id="noSuchRide" />}
            text={<Text id="noSuchRideWhat" />}
          >
            <Button kind="secondary" onPress={() => goTo('/rides')}>
              <Text id="toRides" />
            </Button>
          </Nothing>
        </div>
      ) : failure ? (
        <NotOpened failure={failure} onRetry={again} />
      ) : (
        online && <LoadingCards />
      )}
    </>
  );
}

type RideProps = { ride: AdminRide; mayCorrect: boolean; again: () => Promise<void>; onEnded: () => void };
function Ride({ ride, mayCorrect, person, again, onEnded }: RideProps & Pick<OnePageProps, 'person'>) {
  const names = useNames();
  const { say, toast } = useToast();
  const { line, from, to } = ride;
  // The car may drive away from the way, and the view must not follow it each time.
  const view = useMemo((): Point[] => [from, ...line, to], [line, from, to]);
  const created = new Date(ride.createdAt);
  return (
    <>
      <div className="ride-head">
        <RideState ride={ride} />
        <b>
          {placeName(from)} <span aria-hidden="true">←</span>
          <span className="only-heard">{textOf('destination')}</span> {placeName(to)}
        </b>
        <span className="quiet">
          <bdi>{syrianDay(created)}</bdi> <bdi>{syrianTime(created)}</bdi>
        </span>
      </div>
      {ride.marks.length > 0 && (
        <Notice kind="warning">
          <strong>
            <Text id="needsLook" />
          </strong>
          {ride.marks.map((mark) => {
            const text = `mark_${mark}`;
            return (
              <span key={mark} className="mark">
                {isText(text) ? <Text id={text} /> : <Text id="unknownMark" values={{ mark }} />}
              </span>
            );
          })}
        </Notice>
      )}
      <WhyLeft ride={ride} />
      <div className="ride-parts">
        <div className="ride-map">
          <CityMap
            view={view}
            names={names}
            route={line}
            driven={ride.track}
            chosen={to}
            car={ride.captain?.position ?? undefined}
          />
          <p className="map-key">
            <span data-line="route">
              <Text id="plannedWay" />
            </span>
            {ride.track.length > 1 && (
              <span data-line="driven">
                <Text id="drivenWay" />
              </span>
            )}
          </p>
        </div>
        <div className="ride-side">
          <Price ride={ride} />
          {ride.commission && (
            <Commission {...{ ride, commission: ride.commission, mayCorrect, again, onEnded }} onDone={say} />
          )}
          {ride.penalty && <PenaltyOfRide penalty={ride.penalty} person={person} />}
          <Between {...{ ride, again, onEnded, say }}>
            <div className="card people">
              <Person ride={ride} whose="customer" onShown={say} onEnded={onEnded} />
              {ride.captain && (
                <Person
                  key={`${ride.captain.name} ${ride.captain.hiddenNumber}`}
                  ride={ride}
                  whose="captain"
                  onShown={say}
                  onEnded={onEnded}
                />
              )}
            </div>
          </Between>
          {person.permissions.includes('answerPeople') && (
            <CancelForCustomer {...{ ride, again, onEnded, say }} />
          )}
          {ride.note && (
            <Notice kind="information">
              <Text id="noteForCaptain" />: <bdi>{ride.note}</bdi>
            </Notice>
          )}
        </div>
      </div>
      <Happened ride={ride} />
      {toast}
    </>
  );
}

/** A captain gave the ride back and said why. The team calls the customer when the place is not safe (AC-10). */
function WhyLeft({ ride: { events, customer } }: { ride: AdminRide }) {
  const left = events.filter(({ kind, reason }) => kind === 'withdrew' && reason).at(-1);
  if (!left) return null;
  const why = `left_${left.reason}`;
  const isUnsafe = left.reason === 'unsafe_area';
  const [customerName = ''] = customer.name.split(' ');
  return (
    <Notice kind={isUnsafe ? 'warning' : 'information'}>
      <Text
        id="left_ride"
        values={{
          captain: left.captain ?? '',
          time: syrianTime(new Date(left.at)),
          reason: isText(why) ? textOf(why) : left.reason,
        }}
      />
      {isUnsafe && (
        <>
          {' '}
          <Text id="left_no_effect" /> <Text id="left_call" values={{ customer: customerName }} />
        </>
      )}
    </Notice>
  );
}

/** Without a title it only keeps its place on the page. */
function Section({ title, children }: { title?: TextId | false; children: ReactNode }) {
  const id = useId();
  return (
    <section className="ride-section" aria-labelledby={title ? id : undefined}>
      {title && (
        <h2 id={id}>
          <Text id={title} />
        </h2>
      )}
      {children}
    </section>
  );
}

const Pair = ({ label, value, isTotal }: { label: ReactNode; value: ReactNode; isTotal?: boolean }) => (
  <p className={isTotal ? 'pair total' : 'pair'}>
    <span>{label}</span> <b>{value}</b>
  </p>
);

/** Its lines add up to the price, because somebody may calculate them again on the phone with a customer. */
function Price({ ride }: { ride: AdminRide }) {
  const { tariff, aleppo, prices, cash, discount, received } = ride;
  const { waiting, penalties } = cash;
  const locked = (aleppo ?? tariff)?.price ?? ride.price;
  const isStopped = prices.some(({ why }) => why === 'stopped');
  const first = prices[0];
  return (
    <Section title="howPrice">
      <div className="card roomy">
        {aleppo ? <PartsToAleppo of={aleppo} /> : tariff && <PartsInAzaz of={tariff} />}
        <Pair isTotal label={<Text id="lockedPrice" />} value={amount(locked)} />
        {first && first.price !== locked && (
          <Pair label={<Text id="firstPrice" />} value={amount(first.price)} />
        )}
        {isFree(ride) ? (
          <Pair isTotal label={<Text id="due" />} value={<Text id="nothingDue" />} />
        ) : (
          isStopped && (
            <>
              <Pair isTotal label={<Text id="stoppedPrice" />} value={amount(cash.price)} />
              <small className="quiet">
                <Text id={aleppo ? 'stoppedOnTheRoad' : 'stoppedPriceWhat'} />
              </small>
            </>
          )
        )}
        {!isFree(ride) && (
          <>
            {waiting > 0 && <Pair label={<Text id="ofWaiting" />} value={sign(waiting)} />}
            {discount > 0 && <Pair label={<Text id="customersDiscount" />} value={sign(-discount)} />}
            {penalties > 0 && <Pair label={<Text id="ofEarlierCaptains" />} value={sign(penalties)} />}
            {(waiting > 0 || discount > 0 || penalties > 0) && (
              <Pair isTotal label={<Text id="cashOfRide" />} value={amount(cash.due)} />
            )}
          </>
        )}
        {received !== null && <Pair label={<Text id="receivedCash" />} value={amount(received)} />}
        <small className="quiet">
          <ByWhich ride={ride} />
        </small>
      </div>
    </Section>
  );
}

const km = (metres: number) => Math.round(metres / 100) / 10;
/** From left to right inside the sentence, or the sign goes behind its number. */
const sign = (minor: number) => (
  <>
    <bdi dir="ltr">
      {minor > 0 ? '+' : '−'}
      {digits(Math.abs(minor))}
    </bdi>{' '}
    {CURRENCY}
  </>
);

/** By kilometre and minute. */
function PartsInAzaz({ of: tariff }: { of: NonNullable<AdminRide['tariff']> }) {
  const { opening, inside, outside, minutes, minutesAmount, minimum } = tariff;
  const whole = (minor: number) => Math.round(minor / 100) * 100;
  const sum = [opening, inside.amount, outside.amount, minutesAmount].map(whole).reduce((a, b) => a + b);
  const isMinimum = tariff.price === minimum && sum < minimum;
  const rounding = isMinimum ? 0 : tariff.price - sum;
  return (
    <>
      <Pair label={<Text id="opening" />} value={inPounds(opening)} />
      {(inside.metres > 0 || outside.metres === 0) && (
        <Pair
          label={<Text id="kmInsideCity" values={{ km: km(inside.metres) }} />}
          value={inPounds(inside.amount)}
        />
      )}
      {outside.metres > 0 && (
        <Pair
          label={<Text id="kmOutsideCity" values={{ km: km(outside.metres) }} />}
          value={inPounds(outside.amount)}
        />
      )}
      <Pair
        label={<Text id="aboutMinutes" values={{ minutes: counted('minute', minutes) }} />}
        value={inPounds(minutesAmount)}
      />
      {rounding !== 0 && <Pair label={<Text id="rounding" />} value={sign(rounding)} />}
      {isMinimum && <Pair label={<Text id="sum" />} value={amount(sum)} />}
      <small className="quiet">
        <Text id={isMinimum ? 'lowerThanMinimum' : 'minimumNotNeeded'} values={{ amount: amount(minimum) }} />
      </small>
    </>
  );
}

/** One published price, and what the door lies beyond its point (RIDE-43). */
function PartsToAleppo({ of }: { of: NonNullable<AdminRide['aleppo']> }) {
  const { point, pointPrice, furtherMetres, furtherKm, furtherPrice, agreed, price } = of;
  return (
    <>
      <Pair label={<Text id="priceOfPoint" values={{ point }} />} value={amount(pointPrice)} />
      {furtherPrice > 0 && (
        <Pair
          label={<Text id="furtherThan" values={{ km: km(furtherMetres), price: digits(furtherKm) }} />}
          value={sign(furtherPrice)}
        />
      )}
      {agreed !== null && price > pointPrice + furtherPrice && (
        <Pair label={<Text id="agreedBefore" />} value={sign(price - pointPrice - furtherPrice)} />
      )}
    </>
  );
}

const ByWhich = ({ ride: { aleppo, tariff, vehicleType } }: { ride: AdminRide }) => {
  const vehicle = textOf(vehicleType);
  if (aleppo) {
    return <Text id="byAleppoPrices" values={{ date: syrianDay(new Date(aleppo.startsAt)), vehicle }} />;
  }
  return (
    tariff && (
      <Text
        id="byTariff"
        values={{ date: syrianDay(new Date(tariff.startsAt)), period: tariff.period, vehicle }}
      />
    )
  );
};

/** What the customer owes the captain of this ride. What is done about it stands where it belongs. */
function PenaltyOfRide({
  penalty,
  person,
}: { penalty: NonNullable<AdminRide['penalty']> } & Pick<OnePageProps, 'person'>) {
  const may = (permission: OnePageProps['person']['permissions'][number]) =>
    person.permissions.includes(permission);
  return (
    <div className="card roomy">
      <Pair label={<Text id="penaltyForCaptain" />} value={amount(penalty.amount)} />
      <PenaltyState state={penalty.state} />
      {penalty.hasObjection && may('decideComplaints') && (
        <button
          type="button"
          className="small-button plain"
          onClick={() => goTo(`/complaints/objection/${penalty.id}`)}
        >
          <Text id="openObjection" />
        </button>
      )}
      {may('suspendCustomers') && (
        <button
          type="button"
          className="small-button plain"
          onClick={() => goTo(`/customers/${penalty.customerId}`)}
        >
          <Text id="openCustomerFile" />
        </button>
      )}
    </div>
  );
}

type CommissionProps = Omit<RideProps, 'mayCorrect'> & {
  commission: NonNullable<AdminRide['commission']>;
  mayCorrect: boolean;
  onDone: (words: ReactNode) => void;
};
/** What we took for it. Of a ride with a mark it can be given back, once and with a reason (D-057). */
function Commission({ ride, commission, mayCorrect, again, onEnded, onDone }: CommissionProps) {
  const [isOpen, setOpen] = useState(false);
  const { amount: of, state } = commission;
  const { report } = ride;
  return (
    <div className="card roomy">
      <Pair
        label={<Text id="ourCommission" />}
        value={state === 'returned' ? <Text id="zeroGaveBack" /> : amount(of)}
      />
      {report && <Pair label={<Text id={`reported_${report.state}`} />} value={amount(report.amount)} />}
      {state === 'waiting' && (
        <small className="quiet">
          <Text id="givingBackWaits" />
        </small>
      )}
      {mayCorrect && state === 'taken' && of > 0 && ride.marks.length > 0 && (
        <button type="button" className="small-button" onClick={() => setOpen(true)}>
          <Text id="giveCommissionBack" />
        </button>
      )}
      <Sheet isOpen={isOpen} title={<Text id="giveItBackTitle" />} onClose={() => setOpen(false)}>
        {isOpen && (
          <GiveCommissionBack
            rideId={ride.id}
            to={placeName(ride.to)}
            commission={of}
            needsSecond={commission.needsSecond}
            {...{ again, onEnded }}
            onDone={(words) => {
              setOpen(false);
              onDone(words);
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

const firstName = (name: string) => name.split(' ')[0] ?? name;
/** What the last call came to, in the words of whoever has to call them now. */
const HOW: Record<Exclude<NonNullable<AdminRide['lastCall']>['how'], null>, TextId> = {
  ...{ done: 'call_done', lost: 'call_lost', phone_call: 'call_phone_call', ride_over: 'call_ride_over' },
  ...{ not_reachable: 'call_not_reachable', no_answer: 'call_no_answer' },
  // The team calls both in any case, and nobody has to explain why they did not answer.
  ...{ refused: 'call_no_answer', withdrawn: 'call_no_answer' },
};

type BetweenProps = Omit<RideProps, 'mayCorrect'> & { say: (words: ReactNode) => void; children: ReactNode };
/** Both people, and as long as they need each other what the team has to know to stand between them (F011). */
function Between({ ride, again, onEnded, say, children }: BetweenProps) {
  const { captain, lastCall, passedOn, state } = ride;
  const names = { customer: firstName(ride.customer.name), captain: firstName(captain?.name ?? '') };
  // Whose words are being written down. The ride may end meanwhile, or lose its captain.
  const [writing, setWriting] = useState<typeof names & { captainId: string }>();
  const { send, isBusy, failure } = useSend(onEnded);
  const isOn = captain !== null && isRunning(state);
  const notes = passedOn.length > 0 && (
    <ul className="card roomy passed-on">
      {passedOn.map(({ id, by, words, at }) => (
        <li key={id}>
          <span className="as-written">{words}</span>
          <small className="quiet">
            {by}، <bdi>{syrianTime(new Date(at))}</bdi>
          </small>
        </li>
      ))}
    </ul>
  );
  const { how } = lastCall ?? {};
  const isFailed = how === 'not_reachable' || how === 'no_answer' || how === 'refused' || how === 'withdrawn';
  const called = lastCall?.by === 'customer' ? names.captain : names.customer;
  return (
    <Section title={isOn && 'cannotReachEachOther'}>
      {children}
      {isOn && (
        <p className="quiet">
          <Text id="standBetween" />
        </p>
      )}
      {/* As plain words: a letter before a name joins it only there. */}
      {isOn && lastCall && (
        <div className="card roomy">
          <Pair
            label={<Text id="lastTry" />}
            value={
              <>
                <bdi>{syrianTime(new Date(lastCall.at))}</bdi>
                {'، '}
                {textOf(lastCall.by === 'customer' ? 'customerCalled' : 'captainCalled', names)}
              </>
            }
          />
          <Pair
            label={<Text id={isFailed ? 'whyItFailed' : 'howItEnded'} />}
            value={<Text id={how ? HOW[how] : 'call_runs'} values={{ name: called }} />}
          />
          <Pair
            label={textOf('lastPlaceOf', { name: names.captain })}
            value={
              captain.positionAt === null ? (
                <Text id="noPlaceYet" />
              ) : (
                <Text id="ago" values={{ ago: timeAgo(Date.now() - Date.parse(captain.positionAt)) }} />
              )
            }
          />
        </div>
      )}
      {isOn ? notes : notes && <Section title="whatWasPassedOn">{notes}</Section>}
      {isOn && (
        <Button kind="secondary" onPress={() => captain && setWriting({ ...names, captainId: captain.id })}>
          <Text id="writePassedOn" />
        </Button>
      )}
      <Sheet
        isOpen={writing !== undefined}
        title={<Text id="whatDidYouPassOn" />}
        onClose={() => setWriting(undefined)}
      >
        {writing && (
          <Question
            text={<Text id="staysWithTheRide" />}
            named={[
              textOf('passedOn_onTheWay', writing),
              textOf('passedOn_newPlace', writing),
              textOf('passedOn_nobody'),
            ]}
            reasons={[]}
            go="save"
            missingWords="needsPassedOn"
            {...{ isBusy, failure }}
            onGo={async (words) => {
              const answer = await send(
                ['passed on', words],
                (options) =>
                  writePassedOn({
                    ...{ path: { id: ride.id }, body: { words, captainId: writing.captainId } },
                    ...options,
                  }),
                again,
              );
              if (answer === undefined) return;
              setWriting(undefined);
              say(<Text id="keptWithTheRide" />);
            }}
          />
        )}
      </Sheet>
    </Section>
  );
}

type PersonProps = {
  ride: AdminRide;
  whose: 'customer' | 'captain';
  onShown: (words: ReactNode) => void;
  onEnded: () => void;
};

/** Whose number is shown is written in the log, so it is shown only when somebody asks. */
function Person({ ride, whose, onShown, onEnded }: PersonProps) {
  const { send, isBusy, failure } = useSend(onEnded);
  const [number, setNumber] = useState<string>();
  const person = ride[whose];
  if (!person) return null;
  const { captain } = ride;
  const show = async () => {
    const answer = await send(whose, (options) =>
      showNumber({ path: { id: ride.id }, body: { whose }, ...options }),
    );
    if (!answer) return;
    setNumber(answer.number);
    onShown(<Text id="numberShown" />);
  };
  return (
    <div className="ride-person">
      <Avatar name={person.name} />
      <span>
        <b>{person.name}</b>
        <small>
          {whose === 'captain' && captain ? (
            <>
              <Text id="captainWith" values={{ model: captain.model, colour: captain.colour }} />،{' '}
              <span className="plate">
                <Text id="plate" values={{ plate: captain.plate }} />
              </span>
            </>
          ) : (
            <Text id="passenger" />
          )}
        </small>
      </span>
      <PhoneNumber
        hiddenNumber={person.hiddenNumber}
        number={number}
        label={whose === 'captain' ? 'showCaptainNumber' : 'showCustomerNumber'}
        isBusy={isBusy}
        onShow={show}
      />
      {failure && (
        <p className="wrong" role="alert">
          {failureText(failure)}
        </p>
      )}
    </div>
  );
}

type Step = { id: string; at?: string | undefined; title: ReactNode; more?: ReactNode };
/** Nearer than this is at the place itself: a phone does not know it better. */
const THERE_METRES = 30;
/** From how late on it is said that the news came later than the thing itself. */
const LATE_MS = 60_000;

function Happened({ ride }: { ride: AdminRide }) {
  const steps = [...stepsOf(ride), ...comingOf(ride)];
  const started = syrianDay(new Date(ride.createdAt));
  const timeOf = (at: string) => {
    const moment = new Date(at);
    const day = syrianDay(moment);
    return day === started ? syrianTime(moment) : `${day.slice(0, 5)} ${syrianTime(moment)}`;
  };
  return (
    <Section title="whatHappened">
      <ol className="card happened">
        {steps.map(({ id, at, title, more }) => (
          <li key={id} data-on={at !== undefined}>
            <b>{title}</b>{' '}
            <small>
              {at ? (
                <>
                  <time dateTime={at} dir="ltr">
                    {timeOf(at)}
                  </time>
                  {more && <>، {more}</>}
                </>
              ) : (
                <Text id="notYet" />
              )}
            </small>
          </li>
        ))}
      </ol>
    </Section>
  );
}

const roundText = (count: number): TextId =>
  count === 1
    ? 'ev_round_one'
    : count === 2
      ? 'ev_round_two'
      : count <= 10
        ? 'ev_round_few'
        : 'ev_round_many';

function stepsOf(ride: AdminRide): Step[] {
  const { events, rounds, customer, state } = ride;
  const wrongCodes = events.filter(({ kind }) => kind === 'code_wrong').length;
  const isStartedOffline = events.some(({ kind }) => kind === 'code_wrong_offline');

  const moreOf = (event: AdminRide['events'][number]): ReactNode => {
    const sum = event.amount === null ? '' : amount(event.amount);
    switch (event.kind) {
      case 'arrived':
        return event.metresAway === null ? null : event.metresAway < THERE_METRES ? (
          <Text id="ev_arrived_there" />
        ) : (
          <Text id="ev_arrived_more" values={{ metres: event.metresAway }} />
        );
      case 'started':
        if (isStartedOffline) return null;
        return wrongCodes > 0 ? (
          <Text id="ev_started_more" values={{ count: wrongCodes }} />
        ) : (
          <Text id="ev_started_first" />
        );
      case 'not_in_his_car':
        return <Text id={state === 'completed' ? 'ev_not_in_his_car_late' : 'ev_not_in_his_car_more'} />;
      case 'destination_changed':
        return <Text id="ev_new_price" values={{ amount: sum }} />;
      case 'stopped':
        return <Text id="ev_reason_customer_wants_out" values={{ amount: sum }} />;
      case 'late_finish':
      case 'finished':
        return <Text id="ev_finished_more" values={{ amount: sum }} />;
      default: {
        const id = `ev_${event.kind}_more`;
        return isText(id) ? <Text id={id} /> : null;
      }
    }
  };
  const ofEvents = events.map((event, index): Step => {
    const id = event.kind === 'started' && isStartedOffline ? 'ev_started_offline' : `ev_${event.kind}`;
    // Of a wrong code and the start with it the news came together, and is told once.
    const isTold = event.kind === 'started' && events[index - 1]?.kind === 'code_wrong_offline';
    const isLate = !isTold && Date.parse(event.receivedAt) - Date.parse(event.at) > LATE_MS;
    const more = moreOf(event);
    const values = { customer: customer.name, captain: event.captain ?? '' };
    return {
      ...{ id: event.id, at: event.at, title: isText(id) ? <Text id={id} values={values} /> : event.kind },
      more: isLate ? (
        <>
          <Text id="heardLater" values={{ time: syrianTime(new Date(event.receivedAt)) }} />
          {more && <>. {more}</>}
        </>
      ) : (
        more
      ),
    };
  });
  const ofRounds = rounds.map(({ at, captains, acceptedAfter }, index): Step => {
    const isOpen = state === 'searching' && index === rounds.length - 1;
    return {
      ...{ id: `round ${at}`, at },
      title: <Text id={roundText(captains)} values={{ count: captains }} />,
      more:
        acceptedAfter !== null ? (
          <Text id="ev_round_accepted" values={{ seconds: counted('second', acceptedAfter) }} />
        ) : (
          !isOpen && <Text id="ev_round_nobody" />
        ),
    };
  });
  // By what happened first. Two at the same moment stay as they were heard of.
  return [...ofEvents, ...ofRounds].sort(
    (one, other) => Date.parse(one.at ?? '') - Date.parse(other.at ?? ''),
  );
}

/** What a ride that is under way still has before it. */
function comingOf({ state }: AdminRide): Step[] {
  if (!isRunning(state)) return [];
  const all: [AdminRide['state'], TextId][] = [
    ['arrived', 'ev_arrived'],
    ['in_progress', 'ev_started'],
    ['completed', 'ev_finished'],
  ];
  const reached = all.findIndex(([one]) => one === state);
  return all.slice(reached + 1).map(([one, title]) => ({ id: `coming ${one}`, title: <Text id={title} /> }));
}
