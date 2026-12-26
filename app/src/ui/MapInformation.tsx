import { elevationSources, type LinkText, mapSources } from './texts';

/** The card with the sources of the map and the heights (VIEW-13, SRC-2). */
export function MapInformation() {
  return (
    <div class="card">
      <div class="sources">
        <Line parts={mapSources} />
        <Line parts={elevationSources} />
      </div>
    </div>
  );
}

function Line({ parts }: { parts: readonly (string | LinkText)[] }) {
  return (
    <p>
      {parts.map((part) =>
        typeof part === 'string' ? (
          part
        ) : (
          <a href={part.to} target="_blank" rel="noopener">
            {part.text}
          </a>
        ),
      )}
    </p>
  );
}
