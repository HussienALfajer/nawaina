import {
  Component,
  Fragment,
  createRef,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
/*
 * The movements of the approved drawing, to be copied into the next one. Not product code.
 * Needs classes .ph (the phone) and .abox (the admin panel) with position: relative, and per page
 * .pg > .scr or .paper. The CSS is in drawing.css.
 */
export const IN = 'cubic-bezier(.2,.8,.2,1)',
  OUT = 'cubic-bezier(.55,0,.35,1)',
  OVER = 'cubic-bezier(.2,1.35,.4,1)';
export const speed = { slow: 1 };
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const go = (
  e: Element | null | undefined,
  f: Keyframe[],
  ms: number,
  o: KeyframeAnimationOptions = {},
) =>
  e && !calm()
    ? e.animate(f, {
        duration: ms * speed.slow,
        easing: IN,
        fill: 'backwards',
        ...o,
        delay: ((o.delay as number) ?? 0) * speed.slow,
      })
    : undefined;
const last = { x: 0, y: 0, tile: undefined as undefined | { html: string; r: DOMRect } };
const press = (e: Event) => {
  const b = (e.target as Element).closest?.('button,.choice,.pull');
  if (!b) return;
  const r = b.getBoundingClientRect(),
    p = e as PointerEvent;
  const key = !('clientX' in e) || (!p.clientX && !p.clientY);
  last.x = key ? r.x + r.width / 2 : p.clientX;
  last.y = key ? r.y + r.height / 2 : p.clientY;
  const t = b.querySelector('.tile');
  last.tile = t ? { html: t.outerHTML, r: t.getBoundingClientRect() } : undefined;
  if (calm() || e.type !== 'pointerdown' || b.getAttribute('aria-disabled') === 'true') return;
  if (
    b.matches('.button,.row,.choice,.keys button,.sm,.chips button,.seg button,.tab-bar button,.cl button')
  ) {
    const s = document.createElement('span');
    s.className = 'rip';
    const d = Math.max(r.width, r.height) * 2;
    s.style.cssText = `left:${last.x - r.x - d / 2}px;top:${last.y - r.y - d / 2}px;width:${d}px;height:${d}px`;
    b.append(s);
    go(
      s,
      [
        { transform: 'scale(0)', opacity: 0.28 },
        { transform: 'scale(1)', opacity: 0 },
      ],
      620,
      { fill: 'both' },
    )!.onfinish = () => s.remove();
  }
};
if (typeof window !== 'undefined') {
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, press, true);
  addEventListener(
    'click',
    (e) => {
      const c = (e.target as Element).closest?.('.button')?.querySelector('.circle .icon');
      go(
        c,
        [
          { transform: 'none', opacity: 1 },
          { transform: 'translateX(-16px)', opacity: 0, offset: 0.42 },
          { transform: 'translateX(16px)', opacity: 0, offset: 0.43 },
          { transform: 'none', opacity: 1 },
        ],
        420,
      );
    },
    true,
  );
  for (const t of ['animationstart', 'transitionrun'])
    addEventListener(
      t,
      (e) => {
        if (speed.slow !== 1)
          for (const a of (e.target as Element).getAnimations())
            if (!(a instanceof Animation && !('animationName' in a) && !('transitionProperty' in a)))
              a.playbackRate = 1 / speed.slow;
      },
      true,
    );
}
export const lastTile = () => last.tile;
const frame = (e: Element) => (e.closest('.ph') ?? e.closest('.abox') ?? e.parentElement!) as HTMLElement;
/** A still copy of what leaves, so that it can move while the new one is already there. */
export function ghost(el: HTMLElement) {
  const f = frame(el),
    a = el.getBoundingClientRect(),
    b = f.getBoundingClientRect(),
    g = el.cloneNode(true) as HTMLElement;
  const from = [el, ...el.querySelectorAll<HTMLElement>('*')],
    to = [g, ...g.querySelectorAll<HTMLElement>('*')];
  const tops = from.map((x, i) => (x.scrollTop ? [i, x.scrollTop] : 0)).filter(Boolean) as number[][];
  g.classList.add('ghost');
  g.inert = true;
  g.setAttribute('aria-hidden', 'true');
  to.forEach((x) => x.removeAttribute('id'));
  g.style.cssText += `;position:absolute;left:${a.x - b.x - f.clientLeft}px;top:${a.y - b.y - f.clientTop}px;width:${a.width}px;height:${a.height}px;margin:0;z-index:4;pointer-events:none`;
  return {
    g,
    put() {
      f.append(g);
      tops.forEach(([i, t]) => {
        to[i!]!.scrollTop = t!;
      });
      from.forEach((x, i) => {
        if (x.matches('.ly,.ground i'))
          x.getAnimations().forEach((q, j) => {
            const r = to[i]!.getAnimations()[j];
            if (r) r.currentTime = q.currentTime;
          });
      });
    },
    f,
  };
}
const gone = (g: HTMLElement, a?: Animation) => {
  if (a) {
    a.onfinish = () => g.remove();
    setTimeout(() => g.remove(), 2600 * speed.slow);
  } else g.remove();
};
export type Kind = 'push' | 'pop' | 'fade' | 'rise' | 'drop' | 'wipe' | 'launch';
type P = { k: string; kind: (from: string, to: string) => Kind; children: ReactNode };
type Snap = { g: ReturnType<typeof ghost>; fly: Map<string, DOMRect> } | null;
export class Pages extends Component<P> {
  box = createRef<HTMLDivElement>();
  override getSnapshotBeforeUpdate(p: P): Snap {
    const e = this.box.current;
    if (p.k === this.props.k || !e || calm()) return null;
    return {
      g: ghost(e),
      fly: new Map(
        [...e.querySelectorAll('[data-fly]')].map((x) => [
          x.getAttribute('data-fly')!,
          x.getBoundingClientRect(),
        ]),
      ),
    };
  }
  override componentDidUpdate(p: P, _: unknown, s: Snap) {
    if (!s || p.k === this.props.k) return;
    const n = this.box.current!,
      { g, put, f } = s.g,
      kind = this.props.kind(p.k, this.props.k);
    const top = () => {
        n.style.position = 'relative';
        n.style.zIndex = '5';
      },
      end = (a?: Animation) => {
        if (a)
          a.onfinish = () => {
            n.style.position = '';
            n.style.zIndex = '';
          };
      };
    put();
    let wait = 40;
    if (kind === 'push' || kind === 'pop') {
      const d = kind === 'push' ? -1 : 1;
      gone(
        g,
        go(
          g,
          [
            { transform: 'none', opacity: 1 },
            { transform: `translateX(${-d * 22}%)`, opacity: 0 },
          ],
          300,
          { easing: OUT, fill: 'both' },
        ),
      );
      go(
        n,
        [
          { transform: `translateX(${d * 30}%)`, opacity: 0 },
          { transform: 'none', opacity: 1 },
        ],
        480,
        { delay: 60 },
      );
      wait = 110;
    } else if (kind === 'fade') {
      gone(g, go(g, [{ opacity: 1 }, { opacity: 0 }], 240, { fill: 'both' }));
      go(n, [{ opacity: 0 }, { opacity: 1 }], 320, { delay: 80 });
    } else if (kind === 'rise') {
      top();
      g.style.background = 'var(--ground)';
      gone(
        g,
        go(
          g,
          [
            { transform: 'none', opacity: 1 },
            { transform: 'scale(.92)', opacity: 0.25 },
          ],
          520,
          { fill: 'both' },
        ),
      );
      n.style.background = 'var(--ground)';
      end(
        go(n, [{ transform: 'translateY(100%)' }, { transform: 'none' }], 560, {
          easing: 'cubic-bezier(.2,1.12,.3,1)',
        }),
      );
      wait = 160;
    } else if (kind === 'drop') {
      g.style.background = 'var(--ground)';
      gone(
        g,
        go(g, [{ transform: 'none' }, { transform: 'translateY(104%)' }], 440, { easing: OUT, fill: 'both' }),
      );
      go(
        n,
        [
          { transform: 'scale(.93)', opacity: 0.4 },
          { transform: 'none', opacity: 1 },
        ],
        520,
      );
      wait = 200;
    } else if (kind === 'wipe') {
      top();
      n.style.background = 'var(--ground)';
      const r = n.getBoundingClientRect(),
        q = f.getBoundingClientRect(),
        inside = last.x > q.x && last.x < q.right && last.y > q.y && last.y < q.bottom,
        x = inside ? last.x - r.x : r.width / 2,
        y = inside ? last.y - r.y : r.height * 0.75,
        R = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      gone(g, go(g, [{ transform: 'none' }, { transform: 'scale(.96)' }], 640, { fill: 'both' }));
      end(
        go(
          n,
          [{ clipPath: `circle(0 at ${x}px ${y}px)` }, { clipPath: `circle(${R}px at ${x}px ${y}px)` }],
          640,
          { easing: 'cubic-bezier(.45,.05,.2,1)' },
        ),
      );
      wait = 240;
    } else {
      const hero = g.querySelector('.hero') as HTMLElement,
        H = g.offsetHeight;
      g.style.overflow = 'hidden';
      g.style.background = '#1A1920';
      if (hero) {
        go(hero, [{ flexBasis: hero.offsetHeight + 'px' }, { flexBasis: H + 'px' }], 620, {
          fill: 'both',
          easing: 'cubic-bezier(.5,0,.2,1)',
        });
        go(g.querySelector('.paper'), [{ transform: 'none' }, { transform: 'translateY(110%)' }], 420, {
          fill: 'both',
          easing: OUT,
        });
        go(
          g.querySelector('.rider'),
          [
            { transform: 'none' },
            { transform: 'translateX(14px) rotate(6deg)', offset: 0.35 },
            { transform: 'rotate(-3deg) scale(1.25)', offset: 0.75 },
            { transform: 'scale(1.25)' },
          ],
          1000,
          { fill: 'both' },
        );
        g.querySelectorAll('.ly,.ground i').forEach((x) =>
          x.getAnimations().forEach((a) => {
            a.playbackRate = 9;
          }),
        );
      }
      gone(
        g,
        go(
          g,
          [
            { clipPath: 'inset(0 0 0 0)' },
            { clipPath: 'inset(0 0 0 0)', offset: 0.6, easing: 'cubic-bezier(.6,0,.3,1)' },
            { clipPath: 'inset(0 0 0 100%)' },
          ],
          1300,
          { fill: 'both', easing: 'linear' },
        ),
      );
      wait = 780;
    }
    // The same thing in both pages travels from its old place to its new one.
    n.querySelectorAll<HTMLElement>('[data-fly]').forEach((e) => {
      const a = s.fly.get(e.dataset.fly!);
      if (!a) return;
      const b = e.getBoundingClientRect();
      go(
        e,
        [
          {
            transformOrigin: '0 0',
            transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.width / b.width},${a.height / b.height})`,
          },
          { transformOrigin: '0 0', transform: 'none' },
        ],
        520,
      );
    });
    stagger(n, wait);
  }
  override componentDidMount() {
    if (this.box.current && !calm()) stagger(this.box.current, 120);
  }
  override render() {
    return (
      <div className="pg" ref={this.box}>
        <Fragment key={this.props.k}>{this.props.children}</Fragment>
      </div>
    );
  }
}
export function stagger(n: Element, wait: number) {
  let i = 0;
  const kids: Element[] = [];
  n.querySelectorAll('.scr,.paper,.sheet-paper').forEach((s) =>
    [...s.children].forEach((c) => {
      if (c.matches('.fill,.sym') || c.hasAttribute('data-fly') || c.matches('.foot')) return;
      if (c.matches('.list,.choices,.keys')) kids.push(...[...c.children].slice(0, 12));
      else kids.push(c);
    }),
  );
  kids.slice(0, 22).forEach((c) =>
    go(
      c,
      [
        { transform: 'translateY(18px)', opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      440,
      { delay: wait + i++ * 32 },
    ),
  );
}
/** Leaves with a movement of its own when it is taken away. */
export function useLeave(move: (g: HTMLElement) => Animation | undefined) {
  const r = useRef<HTMLDivElement>(null),
    m = useRef(move);
  m.current = move;
  useLayoutEffect(() => {
    const e = r.current;
    return () => {
      if (!e || calm() || !e.isConnected) return;
      const { g, put } = ghost(e);
      put();
      gone(g, m.current(g));
    };
  }, []);
  return r;
}
/** Digits that turn like a meter. */
export function Roll({ n }: { n: number }) {
  const [on, setOn] = useState(calm());
  useEffect(() => {
    const t = setTimeout(() => setOn(true), 90);
    return () => clearTimeout(t);
  }, []);
  const d = String(n);
  return (
    <span className="roll" dir="ltr">
      <span className="sr">{d}</span>
      {[...d].map((c, i) => (
        <span key={d.length - i} className="rc" aria-hidden="true">
          <u>{c}</u>
          <i
            style={{
              transform: `translateY(-${(on ? +c : 0) * 10}%)`,
              transitionDelay: `${(d.length - 1 - i) * 60 * speed.slow}ms`,
            }}
          >
            {'0123456789'.split('').map((x) => (
              <b key={x}>{x}</b>
            ))}
          </i>
        </span>
      ))}
    </span>
  );
}
/** Follows a value smoothly. */
export function useFollow(v: number[], ms: number) {
  const [x, setX] = useState(v),
    cur = useRef(v),
    id = v.map((n) => Math.round(n * 1e4)).join();
  useEffect(() => {
    const a = cur.current,
      t0 = performance.now(),
      T = ms * speed.slow;
    if (calm() || a.length !== v.length) {
      cur.current = v;
      setX(v);
      return;
    }
    if (a.every((q, i) => Math.abs(q - v[i]!) < 1e-6)) return;
    let f = 0;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / T)),
        e = ms < 400 ? k : 1 - (1 - k) ** 4;
      cur.current = v.map((q, i) => a[i]! + (q - a[i]!) * e);
      setX(cur.current);
      if (k < 1) f = requestAnimationFrame(step);
    };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [id]);
  return x;
}
export function useGrow(key: string, ms: number, wait = 0) {
  const [k, setK] = useState(calm() ? 1 : 0);
  useEffect(() => {
    if (calm()) {
      setK(1);
      return;
    }
    setK(0);
    const t0 = performance.now() + wait * speed.slow;
    let f = 0;
    const step = (t: number) => {
      const q = Math.min(1, Math.max(0, (t - t0) / (ms * speed.slow)));
      setK(q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2);
      if (q < 1) f = requestAnimationFrame(step);
    };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [key]);
  return k;
}
/** The icon that was pressed flies to `to` and becomes the pin there. */
export function flyTile(to: Element | null, wait = 60) {
  const t = last.tile;
  if (!t || !to || calm()) return;
  const f = to.closest('.ph');
  if (!f) return;
  const b = f.getBoundingClientRect(),
    m = (to as SVGGElement).getScreenCTM()!,
    pg = to.closest('.pg'),
    off = pg ? new DOMMatrix(getComputedStyle(pg).transform).m41 : 0,
    q = { x: m.e - off, y: m.f - 12 },
    s = document.createElement('span');
  s.className = 'flyer';
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = t.html;
  s.style.cssText = `left:${t.r.x - b.x}px;top:${t.r.y - b.y}px`;
  f.append(s);
  const dx = q.x - t.r.x - t.r.width / 2,
    dy = q.y - t.r.y - t.r.height / 2;
  const a = go(
    s,
    [
      { transform: 'none' },
      { transform: `translate(${dx * 0.35 - 26}px,${dy * 0.62}px) rotate(-14deg) scale(1.18)`, offset: 0.45 },
      { transform: `translate(${dx}px,${dy}px) scale(.34)`, opacity: 1, offset: 0.95 },
      { transform: `translate(${dx}px,${dy}px) scale(.2)`, opacity: 0 },
    ],
    620,
    { fill: 'both', delay: wait, easing: 'cubic-bezier(.4,0,.2,1)' },
  );
  if (a) a.onfinish = () => s.remove();
  last.tile = undefined;
}
export const shake = (e: Element | null) =>
  go(
    e,
    [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    380,
    { easing: 'ease-out' },
  );
