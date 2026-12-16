// `Now` (INFO-4; D4.11): the current time truncated to the minute, on its date; it does not follow the clock.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { Button } from '../look/controls.tsx';

export function NowButton(): JSX.Element {
  const { selection } = useApp();
  return <Button testId="now-button" label="Now" onClick={() => selection.setNow()} />;
}
