import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.tsx';
import { pullOrdersAt } from './look/shapes.generated.ts';
import { Noon } from './Noon.tsx';
import { Text } from './Text.tsx';

type Props = {
  children: ReactNode;
  /** Sends the order. Until it has been answered, nobody can order again (INV-11). */
  onOrder: () => Promise<unknown>;
  /** What it says while the order is under way. */
  sending: ReactNode;
  /** What has to be chosen first. */
  missing?: ReactNode;
  offline?: boolean;
};

/** A press moves the circle this far, so that people see what to do. */
const HINT = 44;
/** A finger that moved less than this has pressed, not pulled. */
const PRESS = 8;
/** The words are gone when the circle has come this far. */
const WORDS_GONE = 90;

/**
 * Orders a taxi, and nothing else: it makes a real captain drive, so a press alone is not enough.
 * The keyboard and a screen reader press the button that lies behind the part the finger moves.
 */
export function Pull({ children, onOrder, sending, missing, offline = false }: Props) {
  const face = useRef<HTMLDivElement>(null);
  const finger = useRef<{ id: number; from: number; way: number }>(undefined);
  const hint = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Two orders can come before React draws the first one.
  const ordering = useRef(false);
  const [isSending, setIsSending] = useState(false);

  const reason = offline ? <Text id="waitsForInternet" /> : missing;
  const stands = Boolean(reason) || isSending;

  /** How far the circle can go. */
  const wayOf = (element: HTMLElement) =>
    element.clientWidth - Number.parseFloat(getComputedStyle(element).getPropertyValue('--size-pull'));

  const put = (distance: number, how: 'with the finger' | 'by itself') => {
    const { current } = face;
    if (!current) return;
    current.classList.toggle('by-itself', how === 'by itself');
    current.style.setProperty('--pulled-by', `${distance}px`);
    current.style.setProperty('--words', String(Math.max(0, 1 - distance / WORDS_GONE)));
  };

  // The connection can go while a finger holds the circle.
  const isBlocked = Boolean(reason);
  useEffect(() => {
    if (!isBlocked) return;
    finger.current = undefined;
    if (!ordering.current) face.current?.style.setProperty('--pulled-by', '0px');
    if (!ordering.current) face.current?.style.setProperty('--words', '1');
  }, [isBlocked]);
  useEffect(() => () => clearTimeout(hint.current), []);

  const order = async () => {
    if (ordering.current || reason) return;
    ordering.current = true;
    clearTimeout(hint.current);
    setIsSending(true);
    if (face.current) put(wayOf(face.current), 'by itself');
    try {
      await onOrder();
    } catch {
      // The screen says what went wrong. The pull only becomes usable again.
    } finally {
      ordering.current = false;
      setIsSending(false);
      put(0, 'by itself');
    }
  };

  const distance = (event: PointerEvent) => {
    const { from, way } = finger.current ?? { from: event.clientX, way: 0 };
    return Math.min(way, Math.max(0, from - event.clientX));
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (stands || !event.isPrimary || event.button !== 0) return;
    clearTimeout(hint.current);
    const { currentTarget, pointerId, clientX } = event;
    finger.current = { id: pointerId, from: clientX, way: wayOf(currentTarget) };
    currentTarget.setPointerCapture(pointerId);
  };
  const move = (event: PointerEvent) => {
    if (finger.current?.id === event.pointerId) put(distance(event), 'with the finger');
  };
  const up = (event: PointerEvent) => {
    if (finger.current?.id !== event.pointerId) return;
    const { way } = finger.current;
    const pulled = distance(event);
    finger.current = undefined;
    if (way > 0 && pulled >= way * pullOrdersAt) return void order();
    if (pulled >= PRESS) return put(0, 'by itself');
    put(HINT, 'by itself');
    const { current } = face;
    const shown = current && getComputedStyle(current).getPropertyValue('--motion-pull-hint');
    hint.current = setTimeout(() => put(0, 'by itself'), Number.parseFloat(shown || '0'));
  };
  /** The browser took the finger, because it scrolls the page. */
  const cancel = (event: PointerEvent) => {
    if (finger.current?.id !== event.pointerId) return;
    finger.current = undefined;
    put(0, 'by itself');
  };

  const words = reason ?? (isSending ? sending : children);
  return (
    <div className="pull" data-stands={Boolean(reason)} data-sending={isSending}>
      <button type="button" aria-disabled={stands} onClick={order}>
        {words}
      </button>
      <div
        ref={face}
        className="pull-face"
        aria-hidden="true"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
      >
        <span className="pull-way" />
        <Icon name="place" />
        <span className="pull-words">{words}</span>
        <span className="pull-circle">{isSending ? <Noon /> : <Icon name="forward" />}</span>
      </div>
    </div>
  );
}
