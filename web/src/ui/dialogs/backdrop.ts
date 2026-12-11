/**
 * Modal native dialogs (WEB-11, UI-38): a tap or click on the backdrop closes the dialog as `Cancel`
 * does. The backdrop belongs to the `<dialog>` element itself, so a click on it reaches the dialog
 * with the dialog as its target and a point outside the dialog's box.
 */
import type { TargetedMouseEvent } from 'preact';

interface Boxed {
  getBoundingClientRect(): { left: number; right: number; top: number; bottom: number };
}

/** True for a click on the dialog's backdrop, not on the dialog or its content. */
export function isBackdropClick(
  dialog: Boxed,
  event: { readonly target: unknown; readonly clientX: number; readonly clientY: number },
): boolean {
  if (event.target !== dialog) return false;
  const r = dialog.getBoundingClientRect();
  const inside =
    event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
  return !inside;
}

/** A dialog's click handler that closes it on a backdrop click (its `close` event follows). */
export function closeOnBackdropClick(event: TargetedMouseEvent<HTMLDialogElement>): void {
  const dialog = event.currentTarget;
  if (isBackdropClick(dialog, event)) dialog.close();
}
