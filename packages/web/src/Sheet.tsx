import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { Icon } from './Icon.tsx';
import { textOf } from './Text.tsx';

type Props = {
  isOpen: boolean;
  /** One question. */
  title: ReactNode;
  children: ReactNode;
  /** By its button, the backdrop, Escape or the back button of the phone. */
  onClose: () => void;
};

const isRadio = (element?: Element | null): element is HTMLInputElement =>
  element instanceof HTMLInputElement && element.type === 'radio';

/** Of several radio buttons, Tab reaches only the chosen one, and any of them while none is chosen. */
const isStop = (element: Element) =>
  !isRadio(element) ||
  element.checked ||
  !element.closest('dialog')?.querySelector(`[name="${CSS.escape(element.name)}"]:checked`);
const isSameStop = (one: Element | null, other?: Element) =>
  one === other || (isRadio(one) && isRadio(other) && one.name === other.name);

/**
 * Rises from below. It is the browser's own dialog, which keeps everything behind it away from a
 * screen reader and gives the focus back to where it was.
 */
export function Sheet({ isOpen, title, children, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    if (isOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [isOpen]);

  /**
   * Said at once. The browser reports a closed dialog only a moment later, and whoever opened the sheet again
   * within it saw it close by itself.
   */
  const close = () => {
    dialog.current?.close();
    onClose();
  };

  /** Without this, the Tab key goes on into the bar of the browser. */
  const stayInside = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return;
    const all = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href], [tabindex="0"]',
      ),
    ].filter((element) => !element.matches(':disabled') && isStop(element));
    const { activeElement } = document;
    const [first, last] = [all[0], all.at(-1)];
    const leaves = event.shiftKey
      ? isSameStop(activeElement, first) || activeElement === event.currentTarget
      : isSameStop(activeElement, last);
    if (!leaves) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  };

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={id}
      onCancel={(event) => {
        // A file that nobody chose inside the sheet says the same word.
        if (event.target === event.currentTarget) onClose();
      }}
      onClose={() => {
        if (!dialog.current?.open) onClose();
      }}
      onKeyDown={stayInside}
      onClick={(event) => {
        // Everything inside belongs to the element below, so this is the backdrop.
        if (event.target === event.currentTarget) close();
      }}
    >
      {isOpen && (
        <SheetPaper title={title} titleId={id} onClose={close}>
          {children}
        </SheetPaper>
      )}
    </dialog>
  );
}

type Paper = { title: ReactNode; titleId?: string; children: ReactNode; onClose: () => void };

/** What the sheet looks like, without rising. The page of pieces shows its states with it. */
export const SheetPaper = ({ title, titleId, children, onClose }: Paper) => (
  <div className="sheet-paper">
    <div className="sheet-title">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="clear" aria-label={textOf('close')} onClick={onClose}>
        <Icon name="close" />
      </button>
    </div>
    {children}
  </div>
);
