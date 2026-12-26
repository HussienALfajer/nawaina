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

  /** Without this, the Tab key goes on into the bar of the browser. */
  const stayInside = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'Tab') return;
    const all = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'button, input, select, textarea, a[href], [tabindex="0"]',
      ),
      // Of several radio buttons, Tab reaches only the chosen one.
    ].filter((element) => !element.matches(':disabled, [type="radio"]:not(:checked)'));
    const [first, last] = [all[0], all.at(-1)];
    const { activeElement } = document;
    const leaves = event.shiftKey
      ? activeElement === first || activeElement === event.currentTarget
      : activeElement === last;
    if (!leaves) return;
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  };

  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-labelledby={id}
      onClose={onClose}
      onKeyDown={stayInside}
      onClick={(event) => {
        // Everything inside belongs to the element below, so this is the backdrop.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      {isOpen && (
        <SheetPaper title={title} titleId={id} onClose={() => dialog.current?.close()}>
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
