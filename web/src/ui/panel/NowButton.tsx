// `Now` (INFO-4; D4.11). A stub of package 04; package 23 writes it.

import type { JSX } from 'preact';
import { Button } from '../look/controls.tsx';

export function NowButton(): JSX.Element {
  return <Button testId="now-button" label="Now" onClick={() => {}} />;
}
