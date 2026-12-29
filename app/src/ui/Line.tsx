import type { LinkText } from './texts';

/** A line of text with links, which open outside the app (VIEW-2). */
export function Line({ parts }: { parts: readonly (string | LinkText)[] }) {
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
