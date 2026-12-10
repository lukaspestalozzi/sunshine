/** The accessible value of a slider and the like (STEPS.md step 186). Apart from support/ax.ts so
 *  that a unit test can load it without the step machinery. */
import type { CDPSession } from 'playwright-core';

/** The part of a node of Chromium's accessibility tree that the value needs. */
export interface ValueNode {
  ignored: boolean;
  role?: { value?: unknown };
  value?: { value?: unknown };
  properties?: { name: string; value: { value?: unknown } }[];
}

/** The roles whose value text is `aria-valuetext` (WAI-ARIA 1.2). */
const VALUE_TEXT_ROLES = ['slider', 'spinbutton', 'progressbar', 'scrollbar', 'meter', 'separator'];

/**
 * The accessible value of an element, as a screen reader announces it (WAI-ARIA 1.2, Core-AAM): the
 * `aria-valuetext` where the element gives one, else its value. Chromium's accessibility tree fills
 * the node's value with the number even where `aria-valuetext` is set, so the attribute is read
 * from the element for the roles that take it.
 */
export async function accessibleValue(session: CDPSession, n: ValueNode, objectId: string): Promise<string> {
  const str = (v: unknown): string => (v === undefined || v === null ? '' : String(v));
  if (!n.ignored && VALUE_TEXT_ROLES.includes(str(n.role?.value))) {
    const r = await session.send('Runtime.callFunctionOn', {
      objectId,
      functionDeclaration: "function () { return this.getAttribute('aria-valuetext'); }",
      returnByValue: true,
    });
    const text = str(r.result.value);
    if (text !== '') return text;
  }
  const text = str(n.properties?.find((p) => p.name === 'valuetext')?.value.value);
  return text !== '' ? text : str(n.value?.value);
}
