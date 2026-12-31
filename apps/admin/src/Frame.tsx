import type { StaffPerson } from '@nawaina/api-client';
import {
  calm,
  chooseLook,
  Icon,
  move,
  Nothing,
  Notice,
  PassengerMark,
  Sheet,
  textOf as sharedTextOf,
} from '@nawaina/web';
import { useDark } from '@nawaina/web/map';
import { type MouseEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { goTo, useAddress } from './address.ts';
import { AlarmBars, AlarmsProvider, useOpenAlarms } from './alarms.tsx';
import { ComplaintsProvider, useAskedComplaints } from './complaints.ts';
import { ConversationsProvider, useAskedConversations } from './conversations.ts';
import { countOf, DecisionsProvider, useAskedDecisions } from './decisions.ts';
import { type Page, pagesOf } from './pages.ts';
import { Avatar, OfflineBar, useToast } from './parts.tsx';
import { SignalsProvider, useAskedSignals } from './signals.ts';
import { Text, textOf } from './texts.ts';

/** As many as the bar of a phone has room for, beside «المزيد». */
const IN_BAR = 3;

type Props = {
  person: StaffPerson;
  onLeave: () => void;
  isLeaving: boolean;
  /** Why leaving did not work. */
  problem?: ReactNode;
  /** The session is over, without the person's own doing. */
  onEnded: () => void;
};

export function Frame({ person, onLeave, isLeaving, problem, onEnded }: Props) {
  const { pathname, search } = useAddress();
  const [isMenuOpen, setMenuOpen] = useState(false);
  const pages = pagesOf(person);
  const decisions = useAskedDecisions(person, onEnded);
  const waiting = countOf(decisions);
  const alarms = useOpenAlarms(person, onEnded);
  const conversations = useAskedConversations(person, onEnded);
  const unanswered = conversations.data?.waiting ?? 0;
  const complaints = useAskedComplaints(person, onEnded);
  const undecided = complaints.data?.waiting ?? 0;
  const signals = useAskedSignals(person, onEnded);
  const fresh = signals.data?.fresh ?? 0;
  const { say, toast } = useToast();
  const page =
    pages.find(({ path, Ones }) => path === pathname || (Ones && pathname.startsWith(`${path}/`))) ??
    pages.find(({ path }) => path === '/rides') ??
    pages.find(({ path }) => path === '/captains') ??
    pages[0];
  /** Which of its things, from the address. `/rides/` names none. */
  const below = page && pathname.startsWith(`${page.path}/`) ? pathname.slice(page.path.length + 1) : '';
  const asked = below ? page?.Ones?.find(({ under = '' }) => below.startsWith(under)) : undefined;
  const isAllowed = !asked?.permission || person.permissions.includes(asked.permission);
  const One = isAllowed ? asked : undefined;
  const id = below.slice(One?.under?.length ?? 0);
  /** What is on the screen: a page, or one thing of it. */
  const place = One ? pathname : page?.path;
  const [named, setNamed] = useState<{ place: string; title: string }>();
  const onTitle = useCallback((title: string) => setNamed({ place: pathname, title }), [pathname]);
  /** The page as it was left, with what was chosen on it. */
  const left = useRef('');
  if (page && !One) left.current = page.path === pathname ? pathname + search : page.path;
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The first page has no address of its own that somebody could type.
    if (page && !One && page.path !== pathname) goTo(page.path, { instead: true });
  }, [page, One, pathname]);
  // Whoever hears the page or uses the keyboard begins at its title.
  useEffect(() => title.current?.focus(), [place]);

  // The reason stands on the page, which the sheet of a phone covers.
  useEffect(() => {
    if (problem) setMenuOpen(false);
  }, [problem]);

  const open = ({ path }: Page) => {
    setMenuOpen(false);
    // One alarm is opened at once. Of several one is chosen above the page.
    const [only, ...others] = alarms.open;
    const to = path === '/alarms' && only && others.length === 0 ? `${path}/${only.id}` : path;
    if (to !== pathname) goTo(to);
  };
  // The page that is open always has a place in the bar, also when it is far down in the menu.
  const inBar =
    page && pages.indexOf(page) >= IN_BAR ? [...pages.slice(0, IN_BAR - 1), page] : pages.slice(0, IN_BAR);
  const buttonOf = (one: Page) => (
    <button
      key={one.path}
      type="button"
      aria-current={one === page ? 'page' : undefined}
      onClick={() => open(one)}
    >
      <Icon name={one.icon} />
      <span>
        <Text id={one.name} />
      </span>
      {one.path === '/alarms' && alarms.open.length > 0 && (
        <b className="count waiting alarm">{alarms.open.length}</b>
      )}
      {one.path === '/conversations' && unanswered > 0 && <b className="count waiting">{unanswered}</b>}
      {one.path === '/complaints' && undecided > 0 && <b className="count waiting">{undecided}</b>}
      {one.path === '/signals' && fresh > 0 && <b className="count waiting">{fresh}</b>}
      {one.path === '/money' && waiting > 0 && <b className="count waiting">{waiting}</b>}
    </button>
  );
  const who = (
    <span className="person">
      <Avatar name={person.name} />
      <span>
        <b>{person.name}</b> <small>{textOf(person.role)}</small>
      </span>
    </span>
  );
  const leave = (
    <button type="button" className="leave" aria-busy={isLeaving} onClick={onLeave}>
      <Icon name="leave" />
      <span>
        <Text id={isLeaving ? 'leaving' : 'leave'} />
      </span>
    </button>
  );

  return (
    <AlarmsProvider value={alarms}>
      <div className="frame">
        <aside className="rail">
          <div className="rail-brand">
            <PassengerMark />
            <b>
              {sharedTextOf('brand')} <small>{sharedTextOf('admin')}</small>
            </b>
          </div>
          <nav aria-label={textOf('pages')}>{pages.map(buttonOf)}</nav>
          {leave}
        </aside>
        <div className="frame-main">
          <AlarmBars alarms={alarms} shown={One && page?.path === '/alarms' ? id : undefined} say={say} />
          <header>
            {One && page && (
              <button
                type="button"
                className="back"
                aria-label={textOf('back')}
                onClick={() => goTo(left.current || page.path)}
              >
                <Icon name="forward" />
              </button>
            )}
            <h1 ref={title} key={place} tabIndex={-1}>
              {One && named?.place === place ? (
                named?.title
              ) : page ? (
                <Text id={One?.name ?? page.title ?? page.name} />
              ) : (
                sharedTextOf('admin')
              )}
            </h1>
            <DayAndNight />
            {who}
          </header>
          <main key={place}>
            {problem && <Notice kind="error">{problem}</Notice>}
            {One && page ? (
              <DecisionsProvider value={decisions}>
                <ComplaintsProvider value={complaints}>
                  <SignalsProvider value={signals}>
                    <One.Content id={id} onTitle={onTitle} onEnded={onEnded} person={person} />
                  </SignalsProvider>
                </ComplaintsProvider>
              </DecisionsProvider>
            ) : page ? (
              <DecisionsProvider value={decisions}>
                <ConversationsProvider value={conversations}>
                  <ComplaintsProvider value={complaints}>
                    <SignalsProvider value={signals}>
                      <page.Content onEnded={onEnded} person={person} />
                    </SignalsProvider>
                  </ComplaintsProvider>
                </ConversationsProvider>
              </DecisionsProvider>
            ) : (
              <>
                <OfflineBar />
                <div className="card">
                  <Nothing
                    picture={<Icon name="time" />}
                    title={<Text id="noPage" />}
                    text={<Text id="noPageWhat" />}
                  />
                </div>
              </>
            )}
          </main>
          <nav className="phone-bar" aria-label={textOf('pages')}>
            {inBar.map(buttonOf)}
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={isMenuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="more" />
              <span>
                <Text id="more" />
              </span>
            </button>
          </nav>
        </div>
        <Sheet isOpen={isMenuOpen} title={<Text id="allPages" />} onClose={() => setMenuOpen(false)}>
          {who}
          <div className="all-pages">
            {pages.map(buttonOf)}
            {leave}
          </div>
        </Sheet>
        {toast}
      </div>
    </AlarmsProvider>
  );
}

/** The other look opens as a circle from the button. */
function DayAndNight() {
  const isDark = useDark();

  const change = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const wear = () => flushSync(() => chooseLook(isDark ? 'light' : 'dark'));
    if (calm() || !document.startViewTransition) return wear();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(wear).ready.then(
      () =>
        move(
          document.documentElement,
          [{ clipPath: `circle(0 at ${x}px ${y}px)` }, { clipPath: `circle(${far}px at ${x}px ${y}px)` }],
          'day-and-night',
          { easing: 'cubic-bezier(.45, .05, .2, 1)', pseudoElement: '::view-transition-new(root)' },
        ),
      // A second press before this one was drawn. The look has changed all the same.
      () => {},
    );
  };
  return (
    <button
      type="button"
      className="mode"
      aria-label={textOf(isDark ? 'toLight' : 'toDark')}
      onClick={change}
    >
      <Icon name={isDark ? 'day' : 'night'} />
    </button>
  );
}
