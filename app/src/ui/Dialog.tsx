import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';

interface DialogProps {
  readonly title: string;
  readonly class: string;
  /** What the phone's keyboard covers, in pt. The dialog stays above it. */
  readonly keyboard?: number;
  readonly back: () => void;
  readonly children: ComponentChildren;
}

/**
 * The address of a form that is never sent. By it, Chrome and Android's web view take the form for a search. The shape of any
 * other form they send to a server of Google, to learn how to fill it in (PRIVACY-2).
 */
export const UNSENT = 'search';

/**
 * In a low window the answers of a dialog stay in view, and the rest scrolls under them. A control that takes the focus there
 * comes out from under them: Safari leaves it where it is, and Firefox moves it too little with large text. Under a mouse
 * button nothing may move, as in `showInFull`.
 */
function showAboveAnswers({ target, relatedTarget, currentTarget }: FocusEvent): void {
  const [control, dialog] = [target as HTMLElement, currentTarget as HTMLElement];
  const answers = dialog.querySelector('.answers');
  if (!relatedTarget || !control.matches(':focus-visible') || !answers || answers.contains(control)) return;
  const hidden = control.getBoundingClientRect().bottom - answers.getBoundingClientRect().top;
  if (hidden > 0) dialog.scrollBy(0, hidden);
}

/** A dialog over everything else. Escape and a tap beside it lead back. */
export function Dialog({ title, class: name, keyboard = 0, back, children }: DialogProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  /**
   * Whether the pointer went down and up beside the dialog's contents. A drag out of a field or into one counts as a click
   * on the dialog, too. A click without a pointer, as a screen reader makes it, counts as it is.
   */
  const beside = useRef({ down: true, up: true });
  useLayoutEffect(() => {
    const hasRing = document.activeElement?.matches(':focus-visible');
    dialog.current?.showModal();
    if (hasRing) return;
    // Safari shows a ring around what has the focus now, even after a tap.
    const inside = document.activeElement as HTMLElement;
    inside.blur();
    inside.focus({ focusVisible: false });
  }, []);
  return (
    <dialog
      ref={dialog}
      class={name}
      aria-labelledby={id}
      style={{ '--keyboard': `${keyboard}px` }}
      // Escape and Chrome's own way back close a dialog by themselves.
      onClose={back}
      onFocusIn={showAboveAnswers}
      onPointerDown={({ target }) => {
        beside.current = { down: target === dialog.current, up: false };
      }}
      onPointerUp={({ target }) => {
        beside.current.up = target === dialog.current;
      }}
      onClick={({ target }) => {
        const { down, up } = beside.current;
        beside.current = { down: true, up: true };
        if (target === dialog.current && down && up) back();
      }}
    >
      <div>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
