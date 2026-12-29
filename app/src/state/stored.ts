export type Stored = Readonly<Record<string, unknown>>;

/** The object that a stored text holds. An empty one stands for a text that is missing or holds something else (STATE-4). */
export function recordIn(kept: string | null): Stored {
  let value: unknown;
  try {
    value = JSON.parse(kept ?? '{}');
  } catch {
    // Something else wrote there.
  }
  return isRecord(value) ? value : {};
}

export const isRecord = (value: unknown): value is Stored => typeof value === 'object' && value !== null;
