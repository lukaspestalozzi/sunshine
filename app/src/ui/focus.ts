/**
 * For a button that goes away with its tap: the focus goes to the line of sources, where the button had it. Safari would show a
 * ring after a tap, too.
 */
export function handFocusOn(button: HTMLElement): void {
  if (document.activeElement !== button) return;
  const focusVisible = button.matches(':focus-visible');
  document.querySelector<HTMLElement>('.information')?.focus(focusVisible ? {} : { focusVisible });
}
