/**
 * The Search page (SRCH-3 to SRCH-6, SRCH-27, UI-31): the back arrow and the search field in the
 * top bar; below it the notice, `No places found` and the result list, which ends with the
 * attribution line while it shows an entry. One search session per opening of the page, on the map
 * area of the tap that opened it (UI-4); leaving the page ends it, so its text is not kept (UI-2).
 */
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Entry } from '../../core/search';
import type { SearchSession } from '../../services/search/search-session';
import { NOTICE_TEXT } from '../../services/search/search-session';
import { useApp } from '../context';
import { Icon } from '../icons/Icon';
import { PageFrame } from '../pages/PageFrame';
import { removeKeyboardStandIn } from './keyboard';
import './search.css';

export const PLACEHOLDER = 'Search places or coordinates';
export const NONE_FOUND = 'No places found';

function SearchField({ session }: { session: SearchSession }) {
  const ref = useRef<HTMLInputElement>(null);
  const text = session.text.value;

  useLayoutEffect(() => {
    // SRCH-4: empty and focused at each opening; the stand-in hands the keyboard over.
    ref.current?.focus({ preventScroll: true });
    removeKeyboardStandIn();
  }, []);

  return (
    <div class="search-field-box">
      <input
        ref={ref}
        type="search"
        class="search-field"
        data-testid="search-field"
        placeholder={PLACEHOLDER}
        aria-label={PLACEHOLDER}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        enterkeyhint="search"
        value={text}
        onInput={(event) => session.setText(event.currentTarget.value)}
      />
      {text !== '' && (
        <button
          type="button"
          class="round-button search-clear"
          data-testid="search-clear"
          aria-label="Clear"
          onClick={() => {
            session.setText('');
            ref.current?.focus({ preventScroll: true });
          }}
        >
          <Icon name="close" />
        </button>
      )}
    </div>
  );
}

function ResultEntry({ entry, n, onChoose }: { entry: Entry; n: number; onChoose: () => void }) {
  const id = `search-result-${n}`;
  return (
    <li class="search-result-item">
      <button type="button" class="search-result" data-testid={id} onClick={onChoose}>
        <span class="search-result-texts">
          <span class="search-result-title" data-testid={`${id}-title`}>
            {entry.title}
          </span>
          <span class="search-result-line" data-testid={`${id}-line`}>
            {entry.line}
          </span>
        </span>
        <span class="search-result-distance" data-testid={`${id}-distance`}>
          {entry.distance}
        </span>
      </button>
    </li>
  );
}

/** UI-46: the count of the results, announced when it changes. */
function countText(n: number): string {
  return n === 1 ? '1 result' : `${n} results`;
}

export function SearchPage({ hidden }: { hidden: boolean }) {
  const { search, camera, map } = useApp();
  const [session] = useState(() =>
    search.openSession(() => {
      const { lat, lon, zoom } = camera.peek();
      const size = map.size.peek();
      return {
        lat,
        lon,
        zoom,
        widthPt: size.width > 0 ? size.width : window.innerWidth,
        heightPt: size.height > 0 ? size.height : window.innerHeight,
      };
    }),
  );
  useLayoutEffect(() => () => session.dispose(), [session]);

  const { entries, notice, noneFound } = session.view.value;

  return (
    <PageFrame id="search-page" backId="search-back" hidden={hidden} bar={<SearchField session={session} />}>
      <div class="search-page-content">
        <div class="search-status" role="status">
          {notice !== null && (
            <p class="search-notice" data-testid="search-notice">
              {NOTICE_TEXT[notice]}
            </p>
          )}
          {noneFound && (
            <p class="search-notice" data-testid="search-none-found">
              {NONE_FOUND}
            </p>
          )}
          <span class="visually-hidden">{entries.length > 0 ? countText(entries.length) : ''}</span>
        </div>
        {entries.length > 0 && (
          <div class="search-results" data-testid="search-results">
            <ol class="search-result-list" aria-label="Results">
              {entries.map((entry, i) => (
                <ResultEntry
                  key={`${i}:${entry.key}`}
                  entry={entry}
                  n={i + 1}
                  onChoose={() => search.choose(entry, session)}
                />
              ))}
            </ol>
            <p class="search-attribution" data-testid="search-attribution">
              Search:{' '}
              <a href="https://photon.komoot.io/" target="_blank" rel="noopener">
                Photon
              </a>{' '}
              by komoot, ©{' '}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
                OpenStreetMap
              </a>{' '}
              contributors
            </p>
          </div>
        )}
      </div>
    </PageFrame>
  );
}
