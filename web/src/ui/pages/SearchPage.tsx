// The `Search` page: the field, the notice line and the list of entries, which ends with the
// search attribution (FIND-1, FIND-3, FIND-4, SRC-2; D4.11). A stub of package 04: what the search
// controller holds, each element with its test id; package 24 writes the page.

import type { JSX } from 'preact';
import { useApp } from '../look/context.ts';
import { IconButton, Page } from '../look/controls.tsx';

export function SearchPage(): JSX.Element {
  const { search } = useApp();
  const text = search.text.value;
  const entries = search.entries.value;
  const notice = search.notice.value;
  return (
    <Page testId="search-page" backTestId="search-back" title="Search">
      <input
        type="search"
        data-testid="search-field"
        aria-label="Search places or coordinates"
        placeholder="Search places or coordinates"
        value={text}
      />
      {text !== '' && <IconButton testId="search-clear" icon="close" name="Clear" onClick={() => {}} />}
      {notice !== null && (
        <p data-testid="search-notice" role="status">
          {notice}
        </p>
      )}
      {search.noneFound.value && <p data-testid="search-none-found">{'No places found'}</p>}
      {entries.length > 0 && (
        <>
          <ul data-testid="search-results">
            {entries.map((entry, index) => {
              const id = `search-result-${index + 1}`;
              return (
                <li key={entry.place.id}>
                  <button type="button" data-testid={id}>
                    <span data-testid={`search-result-${index + 1}-title`}>{entry.title}</span>
                    <span data-testid={`search-result-${index + 1}-line`}>{entry.line}</span>
                    <span data-testid={`search-result-${index + 1}-distance`}>{entry.distance}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p data-testid="search-attribution">
            {'Search: '}
            <a href="https://photon.komoot.io/" target="_blank" rel="noopener">
              Photon
            </a>
            {' by komoot, © '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
              OpenStreetMap
            </a>
            {' contributors'}
          </p>
        </>
      )}
    </Page>
  );
}
