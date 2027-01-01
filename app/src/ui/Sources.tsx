import notices from 'virtual:licences';
import type { Trail } from '../platform/port';
import { Icon } from './Icon';
import { Line } from './Line';
import { Page } from './Page';
import { elevationSources, mapSources, searchSources, texts, winterSources } from './texts';

/** The page `Sources and licences` (CFG-3). */
export function Sources({ trail }: { trail: Trail }) {
  return (
    <Page step="sources" title={texts.sources} trail={trail}>
      <Line parts={mapSources} />
      <Line parts={winterSources} />
      <Line parts={elevationSources} />
      <Line parts={searchSources} />
      <p>{texts.icons}</p>
      <p>{texts.font}</p>
      <h2>{texts.notices}</h2>
      {notices.map(({ libraries, paragraphs }) => (
        <details>
          <summary class="row">
            {libraries.join(', ')}
            <Icon name="chevron_right" />
          </summary>
          {paragraphs.map((paragraph) => (
            <p>{paragraph}</p>
          ))}
        </details>
      ))}
    </Page>
  );
}
