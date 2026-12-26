import type { StaffPerson } from '@nawaina/api-client';
import {
  calm,
  chooseLook,
  chosenLook,
  Icon,
  move,
  Nothing,
  Notice,
  PassengerMark,
  Sheet,
  textOf as sharedTextOf,
} from '@nawaina/web';
import { type MouseEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { goTo, useAddress } from './address.ts';
import { type Page, pagesOf } from './pages.ts';
import { Avatar, OfflineBar } from './parts.tsx';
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
  const { pathname } = useAddress();
  const [isMenuOpen, setMenuOpen] = useState(false);
  const pages = pagesOf(person);
  const page = pages.find(({ path }) => path === pathname) ?? pages[0];
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // The first page has no address of its own that somebody could type.
    if (page && page.path !== pathname) goTo(page.path, { instead: true });
  }, [page, pathname]);
  // Whoever hears the page or uses the keyboard begins at its title.
  useEffect(() => title.current?.focus(), [page?.path]);

  // The reason stands on the page, which the sheet of a phone covers.
  useEffect(() => {
    if (problem) setMenuOpen(false);
  }, [problem]);

  const open = ({ path }: Page) => {
    setMenuOpen(false);
    if (path !== pathname) goTo(path);
  };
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
        <header>
          <h1 ref={title} key={page?.path} tabIndex={-1}>
            {page ? <Text id={page.name} /> : sharedTextOf('admin')}
          </h1>
          <DayAndNight />
          {who}
        </header>
        <main key={page?.path}>
          {problem && <Notice kind="error">{problem}</Notice>}
          {page ? (
            <page.Content onEnded={onEnded} />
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
          {pages.slice(0, IN_BAR).map(buttonOf)}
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
    </div>
  );
}

const isDarkNow = () => {
  const chosen = chosenLook();
  return chosen === 'device' ? matchMedia('(prefers-color-scheme: dark)').matches : chosen === 'dark';
};

/** The other look opens as a circle from the button. */
function DayAndNight() {
  const [isDark, setDark] = useState(isDarkNow);
  useEffect(() => {
    const device = matchMedia('(prefers-color-scheme: dark)');
    const changed = () => setDark(isDarkNow());
    device.addEventListener('change', changed);
    return () => device.removeEventListener('change', changed);
  }, []);

  const change = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const wear = () => {
      chooseLook(isDark ? 'light' : 'dark');
      flushSync(() => setDark(!isDark));
    };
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
