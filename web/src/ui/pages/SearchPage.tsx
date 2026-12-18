// The `Search` page: the field with its clear button, the notice line, `No places found` and the list
// of entries, which ends with the search attribution while it has entries (FIND-1, FIND-3, FIND-4,
// SRC-2, STATE-1; D4.11). What it shows is the search controller's (`state/search.ts`).
//
// - The field is an `<input>` (SITE-4) named and with the placeholder `Search places or coordinates`;
//   it takes the focus when the page opens and keeps it while the notice line changes (LOOK-5: the
//   notice is a status message). The clear button empties it and gives the focus back to it.
// - Each entry is a `<button>` (D8): its title and second line on the left, the distance at the right;
//   choosing it goes back to the map (FIND-7).
// - While the field is empty, the list is the recent entries (FIND-8; change web-0-13): the heading
//   `Recent`, then the entries, each a `<button>` like a result, without the search attribution. Choosing a
//   recent text puts it into the field and gives the focus back to the field.
// - The texts are Ink on Paper and the second line and the notice Slate on Paper: at least 7:1 (LOOK-5).

import type { CSSProperties, JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { useApp } from '../look/context.ts';
import { IconButton, Link, Page } from '../look/controls.tsx';

const PLACEHOLDER = 'Search places or coordinates';

const S = {
  row: { display: 'flex', alignItems: 'center', gap: 'var(--gap)' },
  field: {
    flex: '1 1 auto',
    minWidth: 0,
    minHeight: 'var(--target)',
    padding: '0 0.75rem',
    borderRadius: '0.5rem',
    font: 'inherit',
  },
  notice: { margin: '0.75rem 0 0', color: 'var(--c-slate)' },
  none: { margin: '0.75rem 0 0' },
  list: { listStyle: 'none', margin: '0.5rem 0 0', padding: 0 },
  entry: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    width: '100%',
    minHeight: 'var(--target)',
    margin: '0.25rem 0',
    padding: '0.5rem 0.75rem',
    border: '0.0625rem solid transparent',
    borderRadius: '0.5rem',
    background: 'var(--c-paper)',
    color: 'var(--c-ink)',
    font: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
  },
  texts: { display: 'flex', flexDirection: 'column', flex: '1 1 auto', minWidth: 0 },
  title: { fontWeight: 700, overflowWrap: 'anywhere' },
  line: { color: 'var(--c-slate)', overflowWrap: 'anywhere' },
  distance: { flex: '0 0 auto', whiteSpace: 'nowrap' },
  attribution: { margin: '0.75rem 0 0' },
  heading: { margin: '0.75rem 0 0', fontSize: 'inherit', fontWeight: 700 },
} as const satisfies Record<string, CSSProperties>;

export function SearchPage(): JSX.Element {
  const { search } = useApp();
  const field = useRef<HTMLInputElement>(null);
  const text = search.text.value;
  const entries = search.entries.value;
  const notice = search.notice.value;
  const recent = search.recent.value;

  // FIND-1: the field is focused when the page opens (after the page's own focus, which runs first).
  useLayoutEffect(() => {
    field.current?.focus({ preventScroll: true });
  }, []);

  return (
    <Page testId="search-page" backTestId="search-back" title="Search">
      <div style={S.row}>
        <input
          ref={field}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="off"
          spellcheck={false}
          data-testid="search-field"
          aria-label={PLACEHOLDER}
          placeholder={PLACEHOLDER}
          value={text}
          style={S.field}
          onInput={(event) => search.setText(event.currentTarget.value)}
        />
        {text !== '' && (
          <IconButton
            testId="search-clear"
            icon="close"
            name="Clear"
            onClick={() => {
              search.setText('');
              field.current?.focus({ preventScroll: true });
            }}
          />
        )}
      </div>
      <div role="status">
        {notice !== null && (
          <p data-testid="search-notice" style={S.notice}>
            {notice}
          </p>
        )}
      </div>
      {search.noneFound.value && (
        <p data-testid="search-none-found" style={S.none}>
          {'No places found'}
        </p>
      )}
      {recent.length > 0 && (
        <>
          <h2 data-testid="search-recent-heading" id="search-recent-heading" style={S.heading}>
            {'Recent'}
          </h2>
          <ul aria-labelledby="search-recent-heading" style={S.list}>
            {recent.map((item, index) => {
              const id = `search-recent-${index + 1}`;
              return (
                <li key={`${index}:${item.entry.kind === 'place' ? item.entry.place.id : item.entry.text}`}>
                  <button
                    type="button"
                    data-testid={id}
                    style={S.entry}
                    onClick={() => {
                      search.chooseRecent(index);
                      if (item.entry.kind === 'text') field.current?.focus({ preventScroll: true });
                    }}
                  >
                    <span style={S.texts}>
                      <span data-testid={`search-recent-${index + 1}-title`} style={S.title}>
                        {item.title}
                      </span>
                      <span data-testid={`search-recent-${index + 1}-line`} style={S.line}>
                        {item.line}
                      </span>
                    </span>
                    {item.distance !== '' && (
                      <span data-testid={`search-recent-${index + 1}-distance`} style={S.distance}>
                        {item.distance}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {entries.length > 0 && (
        <>
          <ul data-testid="search-results" style={S.list}>
            {entries.map((entry, index) => {
              const id = `search-result-${index + 1}`;
              return (
                <li key={`${index}:${entry.place.id}`}>
                  <button type="button" data-testid={id} style={S.entry} onClick={() => search.choose(index)}>
                    <span style={S.texts}>
                      <span data-testid={`search-result-${index + 1}-title`} style={S.title}>
                        {entry.title}
                      </span>
                      <span data-testid={`search-result-${index + 1}-line`} style={S.line}>
                        {entry.line}
                      </span>
                    </span>
                    <span data-testid={`search-result-${index + 1}-distance`} style={S.distance}>
                      {entry.distance}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p data-testid="search-attribution" style={S.attribution}>
            {'Search: '}
            <Link href="https://photon.komoot.io/">Photon</Link>
            {' by komoot, © '}
            <Link href="https://www.openstreetmap.org/copyright">OpenStreetMap</Link>
            {' contributors'}
          </p>
        </>
      )}
    </Page>
  );
}
