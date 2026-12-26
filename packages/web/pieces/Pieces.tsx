import { type ReactNode, useRef, useState } from 'react';
import {
  BlankTicket,
  BookingCard,
  Button,
  Choices,
  CURRENCY,
  chooseLook,
  chosenLook,
  Field,
  Icon,
  type IconName,
  List,
  Loading,
  LoadingChoices,
  LoadingList,
  LoadingSeatPlan,
  type LookChoice,
  Noon,
  NoSeat,
  Nothing,
  Notice,
  PlaceTile,
  Pull,
  Rolling,
  Row,
  Seat,
  type SeatLook,
  SeatPlan,
  Sheet,
  SheetPaper,
  type Tab,
  TabBar,
  Table,
  Ticket,
  useOnline,
  Waiting,
  WaitingButton,
} from '../src/index.ts';
import { COACHES, FRONT, lookOf, PLACE_TYPES } from './examples.ts';

/** `?name=…` puts a long name wherever a name can come from a person, to see whether it fits. */
const longName = new URLSearchParams(location.search).get('name');
const NAMES = longName
  ? { passenger: longName, place: longName, company: longName, card: longName }
  : { passenger: 'هبة', place: 'كراج البولمان', company: 'رُبى للنقل', card: 'تكسي أصفر' };

const nothing = () => {};

/** One state of a piece, with its name below it. */
const State = ({ name, children }: { name: string; children: ReactNode }) => (
  <figure>
    {children}
    <figcaption>{name}</figcaption>
  </figure>
);

const Piece = ({
  name,
  isWide = false,
  children,
}: {
  name: string;
  isWide?: boolean;
  children: ReactNode;
}) => (
  <section aria-label={name}>
    <h2>{name}</h2>
    <div className={isWide ? 'states wide' : 'states'}>{children}</div>
  </section>
);

/** Turns like a meter whenever it changes. */
const Numbers = () => {
  const [price, setPrice] = useState(1_600);
  return (
    <Piece name="رقم يتغيّر">
      <State name="اضغط لترى الأرقام تدور">
        <p>
          <b>
            <Rolling>{price.toLocaleString('en')}</Rolling> {CURRENCY}
          </b>
        </p>
        <Button kind="secondary" onPress={() => setPrice(price === 1_600 ? 850 : 1_600)}>
          غيّر السعر
        </Button>
      </State>
    </Piece>
  );
};

/** Every piece of the screens in every state of docs/specs/M0.3-design-system.md, with invented people. */
export function Pieces() {
  return (
    <main className="pieces">
      <header>
        <h1>صفحة القطع</h1>
        <p>كل قطعة تُبنى منها شاشات نوينا، في كل حالاتها. الأسماء والأرقام مخترعة.</p>
        <LookSetting />
      </header>
      <Buttons />
      <Numbers />
      <Pulls />
      <Fields />
      <ChoiceCards />
      <Rows />
      <Notices />
      <Sheets />
      <Tickets />
      <Seats />
      <Plans />
      <Sales />
      <Tabs />
      <Noons />
      <Icons />
    </main>
  );
}

const LOOKS: [LookChoice, string][] = [
  ['light', 'فاتح'],
  ['dark', 'داكن'],
  ['device', 'كالجهاز'],
];

function LookSetting() {
  const [look, setLook] = useState(chosenLook);
  return (
    <fieldset className="look-choice">
      <legend>المظهر</legend>
      {LOOKS.map(([value, name]) => (
        <label key={value}>
          <input
            type="radio"
            name="look"
            checked={look === value}
            onChange={() => {
              chooseLook(value);
              setLook(value);
            }}
          />
          {name}
        </label>
      ))}
    </fieldset>
  );
}

function Buttons() {
  return (
    <Piece name="الزر">
      <State name="رئيسي">
        <Button onPress={nothing}>احجز المقعد</Button>
      </State>
      <State name="على الأصفر">
        <div className="on-brand">
          <Button kind="onBrand" onPress={nothing}>
            رحلة جديدة
          </Button>
        </div>
      </State>
      <State name="ثانوي">
        <Button kind="secondary" onPress={nothing}>
          شارك رحلتك
        </Button>
      </State>
      <State name="خطر">
        <Button kind="danger" onPress={nothing}>
          ألغِ الرحلة
        </Button>
      </State>
      <State name="اتصال">
        <Button kind="call" onPress={nothing}>
          اتصل بالكابتن
        </Button>
      </State>
      <State name="هادئ">
        <Button kind="quiet" onPress={nothing}>
          أخبرنا ماذا حدث
        </Button>
      </State>
      <State name="تحميل">
        <Button busy onPress={nothing}>
          نحجز المقعد…
        </Button>
      </State>
      <State name="قبل الاختيار">
        <Button missing="اختر مقعدًا أولًا" onPress={nothing}>
          احجز المقعد
        </Button>
      </State>
      <State name="بلا إنترنت">
        <Button offline onPress={nothing}>
          احجز المقعد
        </Button>
      </State>
    </Piece>
  );
}

function Pulls() {
  const isOnline = useOnline();
  const [orders, setOrders] = useState(0);
  const answer = useRef<() => void>(undefined);
  const order = () => {
    setOrders((count) => count + 1);
    return new Promise<void>((done) => {
      answer.current = done;
    });
  };
  return (
    <Piece name="زر السحب">
      <State name="عادي">
        <div className="stack">
          <Pull onOrder={order} sending="نرسل طلبك…" offline={!isOnline}>
            اسحب لتطلب الآن
          </Pull>
          <p className="to-try">للتجربة: بعد السحب ينتظر الزر الرد. اضغط «أجب» ليصل.</p>
          <p role="status">الطلبات: {orders}</p>
          <Button kind="quiet" onPress={() => answer.current?.()}>
            أجب
          </Button>
        </div>
      </State>
      <State name="خطأ">
        <div className="stack">
          <Pull onOrder={async () => {}} sending="نرسل طلبك…">
            اسحب مرة ثانية
          </Pull>
          <Notice kind="error">
            <strong>لم يصل طلبك.</strong> لم تُطلب أي سيارة. اسحب مرة ثانية.
          </Notice>
        </div>
      </State>
      <State name="بلا إنترنت">
        <Pull offline onOrder={async () => {}} sending="نرسل طلبك…">
          اسحب لتطلب الآن
        </Pull>
      </State>
      <State name="قبل الاختيار">
        <Pull missing="اختر وجهتك أولًا" onOrder={async () => {}} sending="نرسل طلبك…">
          اسحب لتطلب الآن
        </Pull>
      </State>
      <State name="انتظار كابتن">
        <WaitingButton pull="اسحب لتطلب الآن">نبحث عن سيارة…</WaitingButton>
      </State>
    </Piece>
  );
}

function Fields() {
  const [empty, setEmpty] = useState('');
  const [name, setName] = useState(NAMES.passenger);
  const [searched, setSearched] = useState('قلعة');
  const [phone, setPhone] = useState('0900 000');
  const [saved, setSaved] = useState('');
  return (
    <Piece name="حقل الكتابة">
      <State name="فارغ">
        <Field label="اسم الراكب" value={empty} onChange={setEmpty} example="مثل: هبة" />
      </State>
      <State name="مكتوب">
        <Field label="اسم الراكب" value={name} onChange={setName} />
      </State>
      <State name="يبحث">
        <Field label="إلى أين؟" icon="search" value={searched} onChange={setSearched} searching="نبحث…" />
      </State>
      <State name="خطأ">
        <Field
          label="رقم الهاتف"
          kind="phone"
          value={phone}
          onChange={setPhone}
          error="الرقم ناقص. اكتب عشرة أرقام تبدأ بـ 09."
        />
      </State>
      <State name="بلا إنترنت">
        <Field
          label="إلى أين؟"
          icon="search"
          value={saved}
          onChange={setSaved}
          example="ابحث في الأماكن المحفوظة"
          offline="بلا إنترنت نبحث في أماكن هاتفك فقط."
        />
      </State>
    </Piece>
  );
}

const Retry = ({ children = 'أعد المحاولة' }: { children?: ReactNode }) => (
  <Button onPress={nothing}>{children}</Button>
);

/** Shows what comes after the places that are held free. */
const Arrival = ({ before, after }: { before: ReactNode; after: ReactNode }) => {
  const [hasArrived, setHasArrived] = useState(false);
  return (
    <div className="stack">
      {hasArrived ? after : before}
      <Button kind="quiet" onPress={() => setHasArrived(!hasArrived)}>
        {hasArrived ? 'أعد التحميل' : 'أظهر المحتوى'}
      </Button>
    </div>
  );
};

function ChoiceCards() {
  const [car, setCar] = useState<'yellow' | 'private' | 'large'>('yellow');
  const yellow = { value: 'yellow', title: NAMES.card, text: 'أربعة ركاب', price: 25_000 } as const;
  const own = { value: 'private', title: 'سيارة خاصة', text: 'مرخّصة ومكيّفة', price: 32_000 } as const;
  return (
    <Piece name="بطاقة الاختيار">
      <State name="عادي">
        <Choices
          label="السيارة"
          chosen={car}
          onChoose={setCar}
          choices={[
            yellow,
            own,
            { value: 'large', title: 'سيارة كبيرة', unavailable: 'لا توجد واحدة قريبة الآن' },
          ]}
        />
      </State>
      <State name="تحميل">
        <Arrival
          before={<LoadingChoices count={3} hasPrice />}
          after={
            <Choices
              label="السيارة"
              chosen="yellow"
              onChoose={nothing}
              choices={[
                yellow,
                { ...own, text: 'مكيّفة', price: 1_240_000 },
                { value: 'large', title: 'سيارة كبيرة', unavailable: 'لا توجد الآن' },
              ]}
            />
          }
        />
      </State>
      <State name="خطأ">
        <Notice kind="error" action={{ text: 'احسبه من جديد', onPress: nothing }}>
          <strong>لم نحسب السعر.</strong> لا نعرض سعرًا قديمًا.
        </Notice>
      </State>
      <State name="بلا إنترنت">
        <Notice kind="offline">يظهر السعر حين يعود الاتصال. اختيارك محفوظ.</Notice>
      </State>
      <State name="فارغ">
        <Nothing picture={<Icon name="coach" />} title="لا رحلات في هذا اليوم" text="جرّب يومًا قريبًا." />
      </State>
    </Piece>
  );
}

function Rows() {
  const rows = (
    <List>
      <Row place="bus_station" title={NAMES.place} text="4.1 كم" end="12 دقيقة" onPress={nothing} />
      <Row place="landmark" title="قلعة حلب" text="3.2 كم" end="9 دقائق" onPress={nothing} />
      <Row place="university" title="جامعة حلب" text="5.0 كم" end="14 دقيقة" onPress={nothing} />
    </List>
  );
  return (
    <Piece name="سطر القائمة">
      <State name="عادي">{rows}</State>
      <State name="تحميل">
        <Arrival before={<LoadingList count={3} hasEnd />} after={rows} />
      </State>
      <State name="خطأ">
        <List>
          <Nothing picture={<Icon name="warning" />} title="لم تُفتح القائمة" text="العطل عندنا، لا في هاتفك.">
            <Retry />
          </Nothing>
        </List>
      </State>
      <State name="بلا إنترنت">
        <div className="stack">
          <Notice kind="offline">هذه أماكن محفوظة على هاتفك.</Notice>
          <List>
            <Row place="bus_station" title={NAMES.place} text="محفوظ" onPress={nothing} />
            <Row place="hospital" title="مشفى الجامعة" text="محفوظ" onPress={nothing} />
          </List>
        </div>
      </State>
      <State name="فارغ">
        <List>
          <Nothing
            picture={<PlaceTile type="unknown" />}
            title="لم نجد هذا المكان"
            text="اكتب معلمًا قريبًا منه، أو ضعه على الخريطة."
          />
        </List>
      </State>
    </Piece>
  );
}

function Notices() {
  return (
    <Piece name="التنبيه">
      <State name="معلومة">
        <Notice kind="information">
          <strong>الكابتن ينتظرك.</strong> ثلاث دقائق بلا أجر.
        </Notice>
      </State>
      <State name="نجاح">
        <Notice kind="success">
          <strong>وصل الدفع.</strong> تذكرتك جاهزة.
        </Notice>
      </State>
      <State name="تحذير">
        <Notice kind="warning">
          <strong>بجانبك رجل.</strong> اختر مقعدًا آخر إن أردت.
        </Notice>
      </State>
      <State name="خطأ">
        <Notice kind="error" action={{ text: 'أعد المحاولة', onPress: nothing }}>
          <strong>لم يصل طلبك.</strong> لم تُطلب أي سيارة.
        </Notice>
      </State>
      <State name="بلا إنترنت">
        <Notice kind="offline">ما تراه من الساعة 10:42.</Notice>
      </State>
    </Piece>
  );
}

const SheetState = ({ name, title, children }: { name: string; title: string; children: ReactNode }) => (
  <State name={name}>
    <div className="behind-sheet">
      <SheetPaper title={title} onClose={nothing}>
        {children}
      </SheetPaper>
    </div>
  </State>
);

function Sheets() {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <Piece name="الورقة">
      <State name="عادي">
        <div className="behind-sheet">
          <SheetPaper title="هل تلغي الرحلة؟" onClose={nothing}>
            <p>الكابتن في الطريق إليك.</p>
            <Button onPress={nothing}>أبقِ الرحلة</Button>
            <Button kind="danger" onPress={nothing}>
              ألغِ الرحلة
            </Button>
          </SheetPaper>
        </div>
        <Button kind="secondary" onPress={() => setIsOpen(true)}>
          افتح الورقة
        </Button>
        <Sheet isOpen={isOpen} title="هل تلغي الرحلة؟" onClose={close}>
          <p>الكابتن في الطريق إليك.</p>
          <Button onPress={close}>أبقِ الرحلة</Button>
          <Button kind="danger" onPress={close}>
            ألغِ الرحلة
          </Button>
        </Sheet>
      </State>
      <SheetState name="تحميل" title="كيف تدفع؟">
        <Loading>نفتح طرق الدفع…</Loading>
      </SheetState>
      <SheetState name="خطأ" title="كيف تدفع؟">
        <Notice kind="error">
          <strong>لم تُفتح طرق الدفع.</strong> حجزك محفوظ كما هو.
        </Notice>
        <Retry />
      </SheetState>
      <SheetState name="بلا إنترنت" title="هل تلغي الرحلة؟">
        <Notice kind="offline">لا يصل الإلغاء إلى الكابتن الآن. اتصل به.</Notice>
        <Button kind="call" onPress={nothing}>
          اتصل بالكابتن
        </Button>
      </SheetState>
      <SheetState name="فارغ" title="رسائلك">
        <Nothing picture={<Icon name="messages" />} title="لا رسائل بعد" text="اكتب للكابتن أين تقف." />
      </SheetState>
    </Piece>
  );
}

const JOURNEY = { company: NAMES.company, from: 'حلب', to: 'دمشق', day: 'الخميس', time: '07:30' };
const OWN = { ...JOURNEY, passenger: NAMES.passenger, seat: 14 };

/** A picture of a code. It cannot be scanned: the real one comes with the ticket (COACH-4). */
function ExampleCode() {
  const corner = (x: number, y: number) =>
    `M${x} ${y}h7v7h-7ZM${x + 1} ${y + 1}v5h5v-5ZM${x + 2} ${y + 2}h3v3h-3Z`;
  const free = (x: number, y: number) => !((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12));
  const dots = Array.from({ length: 21 * 21 }, (_, at) => [at % 21, Math.floor(at / 21)] as const)
    .filter(([x, y]) => free(x, y) && (x * 7 + y * 13 + x * y) % 5 < 2)
    .map(([x, y]) => `M${x} ${y}h1v1h-1Z`);
  return (
    <svg className="example-code" viewBox="0 0 21 21" role="img" aria-label="رمز التذكرة">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d={corner(0, 0) + corner(14, 0) + corner(0, 14) + dots.join('')}
      />
    </svg>
  );
}

const TicketState = ({ name, children }: { name: string; children: ReactNode }) => (
  <State name={name}>
    <div className="on-brand">{children}</div>
  </State>
);

function Tickets() {
  return (
    <Piece name="التذكرة">
      <TicketState name="جاهزة">
        <Ticket {...OWN}>
          <ExampleCode />
        </Ticket>
      </TicketState>
      <TicketState name="بلا إنترنت">
        <Ticket {...OWN}>
          <Notice kind="success">
            <strong>محفوظة على هاتفك.</strong> تعمل بلا إنترنت.
          </Notice>
          <ExampleCode />
        </Ticket>
      </TicketState>
      <TicketState name="ملغاة">
        <Ticket {...OWN} isCancelled>
          <p>أُلغيت يوم الأربعاء. يعود إليك 900&nbsp;ل.س.</p>
        </Ticket>
      </TicketState>
      <TicketState name="تحميل">
        <BlankTicket>
          <Loading>نفتح تذكرتك…</Loading>
        </BlankTicket>
      </TicketState>
      <TicketState name="خطأ">
        <BlankTicket>
          <Nothing
            picture={<Icon name="warning" />}
            title="لم تُفتح التذكرة"
            text="حجزك محفوظ عند الشركة. أعطهم اسمك ورقم هاتفك."
          >
            <Retry />
          </Nothing>
        </BlankTicket>
      </TicketState>
      <TicketState name="فارغ">
        <BlankTicket>
          <Nothing
            picture={<Icon name="tickets" />}
            title="لا تذاكر بعد"
            text="حين تحجز مقعدًا تجد تذكرته هنا."
          />
        </BlankTicket>
      </TicketState>
      <TicketState name="حجز غير مدفوع">
        <BookingCard {...JOURNEY}>
          <Notice kind="warning">
            <strong>بانتظار الدفع.</strong> ادفع 900&nbsp;ل.س في مكتب الشركة قبل السادسة مساءً.
          </Notice>
        </BookingCard>
      </TicketState>
    </Piece>
  );
}

const SEATS: [string, number, SeatLook][] = [
  ['فارغ', 4, 'free'],
  ['اخترته', 11, 'chosen'],
  ['محجوز لرجل', 5, 'man'],
  ['محجوز لامرأة', 2, 'woman'],
  ['محجوز مؤقتًا', 9, 'held'],
  ['لا يُباع هنا', 12, 'unsold'],
];

const SeatState = ({ name, children }: { name: string; children: ReactNode }) => (
  <State name={name}>
    <span className="one-seat">{children}</span>
  </State>
);

function Seats() {
  return (
    <Piece name="المقعد">
      {SEATS.map(([name, number, look]) => (
        <SeatState key={name} name={name}>
          <Seat number={number} look={look} onPress={nothing} />
        </SeatState>
      ))}
      <SeatState name="تحميل">
        <span className="seat" data-look="loading" />
      </SeatState>
      <SeatState name="سبقك أحد">
        <Seat number={8} look="woman" isLost onPress={nothing} />
      </SeatState>
      <SeatState name="بلا إنترنت">
        <Seat number={6} look="free" isStale onPress={nothing} />
      </SeatState>
    </Piece>
  );
}

function PlanToTry({ seats }: { seats: keyof typeof COACHES }) {
  const [chosen, setChosen] = useState<number | undefined>(11);
  return (
    <State name={`${seats} مقعدًا`}>
      <SeatPlan
        rows={COACHES[seats]}
        look={(seat) => (seat === chosen ? 'chosen' : lookOf(seat))}
        onChoose={(seat) => setChosen(seat === chosen ? undefined : seat)}
      />
    </State>
  );
}

function Plans() {
  return (
    <Piece name="البولمان">
      <PlanToTry seats={30} />
      <PlanToTry seats={35} />
      <PlanToTry seats={45} />
      <State name="تحميل">
        <LoadingSeatPlan rows={FRONT} />
      </State>
      <State name="سبقك أحد">
        <SeatPlan
          rows={FRONT}
          look={(seat) => (seat === 8 ? 'woman' : lookOf(seat))}
          lost={8}
          onChoose={nothing}
        />
      </State>
      <State name="بلا إنترنت">
        <SeatPlan
          rows={FRONT}
          look={lookOf}
          onChoose={nothing}
          staleNotice={'المقاعد كما كانت الساعة 10:42. الحجز يحتاج إلى الاتصال.'}
        />
      </State>
      <State name="فارغ">
        <Nothing picture={<NoSeat />} title="لا مقاعد فارغة" text="رحلة 09:00 فيها مقاعد.">
          <Button onPress={nothing}>افتح رحلة 09:00</Button>
        </Nothing>
      </State>
    </Piece>
  );
}

function Sales() {
  return (
    <Piece name="الجدول" isWide>
      <State name="عادي">
        <Table
          label="ما باعه المكتب اليوم"
          columns={[
            { title: 'المقعد' },
            { title: 'الراكب' },
            { title: 'رقم التذكرة' },
            { title: 'كيف دفع' },
            { title: 'الموظف' },
            { title: 'وقت البيع' },
            { title: 'المبلغ (ل.س)', isAmount: true },
          ]}
          rows={[
            { id: '20418', cells: ['4', 'مروان', '20418', 'نقدًا في المكتب', 'يزن', '09:12', 90_000] },
            { id: '20419', cells: ['14', NAMES.passenger, '20419', 'حوالة وصلت', 'يزن', '09:40', 185_000] },
            { id: '20420', cells: ['21', 'نزار', '20420', 'نقدًا في المكتب', 'ريم', '10:05', 1_240_000] },
            { id: '20421', cells: ['22', 'سلمى', '20421', 'نقدًا في المكتب', 'ريم', '10:20', 4_450] },
          ]}
          total={['', 'المجموع', '', '', '', '', 1_519_450]}
        />
      </State>
    </Piece>
  );
}

const TABS: Tab<'home' | 'tickets' | 'messages' | 'account'>[] = [
  { id: 'home', icon: 'home', word: 'الرئيسية' },
  { id: 'tickets', icon: 'tickets', word: 'تذاكر' },
  { id: 'messages', icon: 'messages', word: 'رسائل' },
  { id: 'account', icon: 'account', word: 'حسابك' },
];

function Tabs() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('home');
  return (
    <Piece name="شريط التبويب">
      <State name="عادي">
        <TabBar label="أقسام التطبيق" tabs={TABS} chosen={tab} onChoose={setTab} />
      </State>
    </Piece>
  );
}

function Noons() {
  return (
    <Piece name="النون">
      <State name="تحميل">
        <Loading>نفتح تذكرتك…</Loading>
      </State>
      <State name="على الأصفر">
        <div className="on-brand loading">
          <Noon large />
          <p>تُفتح نوينا…</p>
        </div>
      </State>
      <State name="انتظار كابتن">
        <Waiting>نبحث عن كابتن قريب…</Waiting>
      </State>
    </Piece>
  );
}

const SERVICES: [IconName, string][] = [
  ['taxi', 'تكسي'],
  ['coach', 'بولمان'],
  ['tour', 'رحلة سياحية'],
  ['umrah', 'عمرة'],
  ['seat', 'مقعد'],
  ['captain', 'كابتن'],
  ['home', 'الرئيسية'],
  ['tickets', 'تذاكر'],
  ['messages', 'رسائل'],
  ['account', 'حسابك'],
  ['cash', 'نقدًا'],
  ['time', 'الوقت'],
  ['emergency', 'طوارئ'],
];

function Icons() {
  return (
    <Piece name="الأيقونات" isWide>
      <State name="أنواع الأماكن">
        <ul className="place-types">
          {PLACE_TYPES.map(([type, name]) => (
            <li key={type}>
              <PlaceTile type={type} />
              {name}
            </li>
          ))}
        </ul>
      </State>
      <State name="الخدمات والتبويب، عادية ثم مختارة">
        <ul className="place-types">
          {SERVICES.map(([icon, name]) => (
            <li key={icon}>
              <span className="both">
                <Icon name={icon} chosen={false} />
                {/* Never yellow: it must not look like a tab that is chosen. */}
                {icon !== 'emergency' && <Icon name={icon} chosen />}
              </span>
              {name}
            </li>
          ))}
        </ul>
      </State>
    </Piece>
  );
}
