import { Component, createRef, type ReactNode } from 'react';
import { calm, move } from './motion.ts';

/** How one page takes the place of another (skill `motion`). In Arabic, forward comes from the left. */
export type PageChange = 'forward' | 'back' | 'starts' | 'ends';

const LEAVES = 'cubic-bezier(.55, 0, .35, 1)';
const COMES = 'cubic-bezier(.2, .8, .2, 1)';
/** Longer than any of these movements, for a browser that never reports the end. */
const AT_LAST_MS = 2_000;

/** Where the finger was last, for the page that opens as a circle around it. */
let finger: { x: number; y: number } | undefined;
if (typeof addEventListener === 'function') {
  addEventListener(
    'pointerdown',
    ({ clientX: x, clientY: y }) => {
      finger = { x, y };
    },
    true,
  );
  // The keyboard has no place on the page.
  addEventListener(
    'keydown',
    () => {
      finger = undefined;
    },
    true,
  );
}

type Props = {
  /** Another one is another page. */
  name: string;
  change: (from: string, to: string) => PageChange;
  children: ReactNode;
};

/** A still copy of the page that leaves, so that it can move while the new one is there already. */
function copyOf(page: HTMLElement): HTMLElement {
  const { left, top, width, height } = page.getBoundingClientRect();
  const copy = page.cloneNode(true) as HTMLElement;
  copy.classList.add('page-leaves');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  for (const element of copy.querySelectorAll('[id]')) element.removeAttribute('id');
  Object.assign(copy.style, {
    insetInlineStart: 'auto',
    left: `${left}px`,
    top: `${top}px`,
    width: `${width}px`,
    height: `${height}px`,
  });
  return copy;
}

/** One page at a time. The page that comes answers at once, also while it still moves. */
export class Pages extends Component<Props> {
  readonly #page = createRef<HTMLDivElement>();
  #copy: HTMLElement | undefined;

  override getSnapshotBeforeUpdate(before: Props): HTMLElement | null {
    const page = this.#page.current;
    return before.name === this.props.name || !page || calm() ? null : copyOf(page);
  }

  override componentDidUpdate(before: Props, _: unknown, copy: HTMLElement | null) {
    const page = this.#page.current;
    if (before.name !== this.props.name) page?.scrollTo?.({ top: 0 });
    if (!copy || !page) return;
    // Of fast presses only the last page leaves.
    this.#copy?.remove();
    this.#copy = copy;
    document.body.append(copy);
    this.#move(page, copy, this.props.change(before.name, this.props.name));
    const gone = () => copy.remove();
    copy.getAnimations()[0]?.finished.then(gone, gone);
    setTimeout(gone, AT_LAST_MS);
  }

  override componentWillUnmount() {
    this.#copy?.remove();
  }

  #move(page: HTMLElement, copy: HTMLElement, change: PageChange) {
    const leaves = { easing: LEAVES, fill: 'both' } as const;
    const comes = { easing: COMES, fill: 'backwards' } as const;
    if (change === 'starts') {
      const { left, top, width, height } = page.getBoundingClientRect();
      const [x, y] = finger ? [finger.x - left, finger.y - top] : [width / 2, height * 0.75];
      const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      move(copy, [{ transform: 'none' }, { transform: 'scale(.96)' }], 'page-circle', leaves);
      const circle = [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`];
      const frames = circle.map((clipPath) => ({ clipPath, zIndex: 5 }));
      move(page, frames, 'page-circle', { easing: 'cubic-bezier(.45, .05, .2, 1)' });
    } else if (change === 'ends') {
      const falls = [{ transform: 'none' }, { transform: 'translateY(104%)' }];
      move(copy, falls, 'end-falls', leaves);
      const steps = [
        { transform: 'scale(.93)', opacity: 0.4 },
        { transform: 'none', opacity: 1 },
      ];
      move(page, steps, 'end-reveals', comes);
    } else {
      const side = change === 'forward' ? -1 : 1;
      const away = { transform: `translateX(${-side * 22}%)`, opacity: 0 };
      move(copy, [{ transform: 'none', opacity: 1 }, away], 'page-leaves', leaves);
      const from = { transform: `translateX(${side * 30}%)`, opacity: 0 };
      move(page, [from, { transform: 'none', opacity: 1 }], 'page-comes', comes);
    }
  }

  override render() {
    return (
      <div className="page" ref={this.#page}>
        {this.props.children}
      </div>
    );
  }
}
