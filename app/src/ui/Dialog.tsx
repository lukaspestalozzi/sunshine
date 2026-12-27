import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef } from 'preact/hooks';

interface DialogProps {
  readonly title: string;
  readonly class: string;
  readonly back: () => void;
  readonly children: ComponentChildren;
}

/** A dialog over everything else. Escape and a tap beside it lead back. */
export function Dialog({ title, class: name, back, children }: DialogProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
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
      // Escape and Chrome's own way back close a dialog by themselves.
      onClose={back}
      onClick={({ target }) => target === dialog.current && back()}
    >
      <div>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
