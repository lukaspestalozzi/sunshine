// The dialog with the notices of the bundled libraries (CFG-3; D4.11, D8 decision 9): for each package
// that the published files are built from, its name, version and licence, then its licence text, as
// `web/scripts/notices.mjs` writes them into `src/generated/notices.json` at build time.
//
// The notices are loaded when the dialog opens, as a part of the website's own files, so that the page's
// first load does not carry them. The file is reached through `import.meta.glob`, which needs no file
// to type-check a fresh clone; the build writes it before Vite runs (`pnpm --dir web build`).

import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../look/context.ts';
import { Dialog } from '../look/controls.tsx';

interface Notice {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
  readonly text: string;
}

const NOTICES = import.meta.glob<unknown>('../../generated/notices.json', { import: 'default' });

/** The notices of the file, or null when it holds none that can be read. */
function noticesOf(data: unknown): readonly Notice[] | null {
  if (!Array.isArray(data)) return null;
  const notices = data.filter(
    (n): n is Notice =>
      typeof n === 'object' &&
      n !== null &&
      typeof (n as Notice).name === 'string' &&
      typeof (n as Notice).version === 'string' &&
      typeof (n as Notice).licence === 'string' &&
      typeof (n as Notice).text === 'string',
  );
  return notices.length > 0 ? notices : null;
}

async function loadNotices(): Promise<readonly Notice[] | null> {
  const load = Object.values(NOTICES)[0];
  if (load === undefined) return null;
  return noticesOf(await load());
}

export function LicencesDialog(): JSX.Element {
  const { platform } = useApp();
  // Undefined while loading (STATE-1: `…` in place), null where none could be read.
  const [notices, setNotices] = useState<readonly Notice[] | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    void platform.busy
      .during(
        'open-source licences',
        loadNotices().catch(() => null),
      )
      .then((loaded) => {
        if (live) setNotices(loaded);
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <Dialog testId="licences-dialog" title="Open-source licences" cancel={{ testId: 'licences-dialog-cancel' }}>
      <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        {notices === undefined && <p>{'…'}</p>}
        {notices === null && <p>{'The licence notices could not be loaded.'}</p>}
        {notices?.map((n) => (
          <section key={n.name}>
            <h3 style={{ margin: '1rem 0 0.25rem', fontSize: '1rem' }}>{`${n.name} ${n.version} (${n.licence})`}</h3>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.75rem', margin: 0 }}>
              {n.text}
            </pre>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
