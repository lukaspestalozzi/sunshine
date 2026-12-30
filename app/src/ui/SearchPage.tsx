import { useRef } from 'preact/hooks';
import type { Port } from '../platform/port';
import type { Entry, Search } from '../state/search';
import { topPage } from '../state/trail';
import { box } from './boxes';
import { UNSENT } from './Dialog';
import { searchRoom } from './ground';
import { Icon } from './Icon';
import { layout } from './layout';
import { Line } from './Line';
import { jumpTo } from './motion';
import { showInFull } from './Page';
import { searchSources, texts } from './texts';

const NOTICES = { offline: texts.searchOffline, running: texts.searching, failed: texts.searchUnavailable };

/** The page `Search` or, in the wide layout, the card into which the pill grows (section 3.7 of the spec, DESIGN.md). */
export function SearchPage({ port: { trail, keyboard }, search }: { port: Port; search: Search }) {
  const field = useRef<HTMLInputElement>(null);
  const steps = trail.steps.value;
  const text = search.text.value;
  const entries = search.entries.value;
  const state = search.state.value;
  const isRecent = text.trim() === '';
  /** Only then it floats on the map, and the line to the sun ends before it. */
  const isCard = steps.includes('search') && layout.value.shape === 'wide';
  const type = (words: string) => {
    search.text.value = words;
    field.current?.focus();
  };
  const choose = (entry: Entry) => {
    const target = search.choose(entry);
    if (target) {
      jumpTo(target);
      trail.back();
    } else field.current?.focus();
  };
  /** The key of the keyboard that searches. Coordinates are found already: it leads there. The phone's keyboard then makes room for the list. */
  const askNow = (event: Event) => {
    event.preventDefault();
    const [only] = entries;
    if (only && 'coordinates' in only) return choose(only);
    search.askNow();
    if (keyboard.peek() > 0) field.current?.blur();
  };
  return (
    <section
      class="page search"
      data-open={steps.includes('search')}
      inert={topPage(steps) !== 'search'}
      aria-label={texts.search}
      ref={isCard ? box('search') : null}
      style={{ '--keyboard': `${keyboard.value}px`, '--room': `${searchRoom.value}px` }}
      onFocusIn={showInFull}
    >
      <header>
        <form class="query" action={UNSENT} onSubmit={askNow}>
          <button type="button" class="back" aria-label={texts.back} onClick={trail.back}>
            <Icon name="arrow_back" />
          </button>
          <div class="typed">
            {/* In place of the field's own, because this one can break into lines. */}
            {text === '' && <span aria-hidden="true">{texts.searchHere}</span>}
            <input
              ref={field}
              type="search"
              aria-label={texts.searchHere}
              enterkeyhint="search"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck={false}
              value={text}
              onInput={({ currentTarget }) => {
                search.text.value = currentTarget.value;
              }}
            />
          </div>
          {text !== '' && (
            <button type="button" class="clear" aria-label={texts.clear} onClick={() => type('')}>
              <Icon name="close" />
            </button>
          )}
        </form>
      </header>
      <div class="found">
        <div role="status">
          {state && <p>{NOTICES[state]}</p>}
          {search.isNothingFound.value && <p>{texts.nothingFound}</p>}
          {!isRecent && state !== 'running' && entries.length > 0 && <span class="quiet">{texts.placesFound(entries.length)}</span>}
        </div>
        {isRecent && entries.length > 0 && <h2>{texts.recent}</h2>}
        <ul>
          {entries.map((entry) => {
            const { key, title, detail, metres } = shown(entry, search);
            return (
              <li key={key}>
                <button type="button" class="row" onClick={() => choose(entry)}>
                  <span>
                    {title}
                    <small>{detail}</small>
                  </span>
                  {metres !== undefined && <small>{texts.distance(metres)}</small>}
                </button>
              </li>
            );
          })}
        </ul>
        {!isRecent && entries.length > 0 && <Line parts={searchSources} />}
      </div>
    </section>
  );
}

/** What stands in an entry's row (FIND-4, FIND-6, FIND-8). */
function shown(entry: Entry, search: Search): { key: string; title: string; detail: string; metres?: number } {
  if ('place' in entry) {
    const { id, title, detail } = entry.place;
    return { key: id, title, detail, metres: search.metresTo(entry.place) };
  }
  if ('text' in entry) return { key: `"${entry.text}"`, title: entry.text, detail: texts.typedText };
  return { key: '', title: entry.coordinates, detail: texts.typedCoordinates, metres: search.metresTo(entry.position) };
}
