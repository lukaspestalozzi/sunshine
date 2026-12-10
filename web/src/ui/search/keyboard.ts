/**
 * SRCH-4, WEB-14: phone browsers open the on-screen keyboard only for a field focused inside the
 * tap itself, but the Search page and its field are drawn after the tap. A stand-in field, focused
 * inside the tap, opens the keyboard; the page's field takes the focus from it when it is drawn
 * (the keyboard stays), and the stand-in removes itself as soon as it loses the focus.
 */

let standIn: HTMLInputElement | null = null;

export function focusKeyboardStandIn(): void {
  if (standIn !== null) return;
  const input = document.createElement('input');
  input.type = 'search';
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.setAttribute('autocomplete', 'off');
  // 16 px text keeps iOS from zooming in on focus; the field is invisible and takes no room.
  input.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none;';
  input.addEventListener('blur', removeKeyboardStandIn, { once: true });
  document.body.append(input);
  standIn = input;
  input.focus({ preventScroll: true });
}

export function removeKeyboardStandIn(): void {
  const input = standIn;
  standIn = null;
  input?.remove();
}
