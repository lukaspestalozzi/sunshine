// The Settings button beside the search pill (VIEW-2, VIEW-10; D4.11): it opens `Settings`. A round icon
// button with the fixed accessible name `Settings` (LOOK-5) and a touch target of 48 × 48 pt.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { IconButton } from '../look/controls.tsx';

export function SettingsButton(): JSX.Element {
  const { router } = useApp();
  return (
    <IconButton testId="settings-button" icon="settings" name="Settings" onClick={() => router.open('settings')} />
  );
}
