/**
 * An input field that the kind's table (../engine/kinds.ts) requires: the engine has checked its
 * presence, and this narrows the optional type the table gives every field.
 */
export function required<T>(value: T | undefined, field: string): T {
  if (value === undefined) throw new Error(`the input has no ${field}`);
  return value;
}
