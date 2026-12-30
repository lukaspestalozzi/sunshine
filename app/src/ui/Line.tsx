import type { LineText, LinkText } from './texts';

const part = (text: string | LinkText) =>
  typeof text === 'string' ? (
    text
  ) : (
    <a href={text.to} target="_blank" rel="noopener">
      {text.text}
    </a>
  );

/** A line of text with links, which open outside the app (VIEW-2). */
export function Line({ parts }: { parts: LineText }) {
  return (
    <p>
      {parts.map((text) =>
        typeof text === 'string' || 'to' in text ? part(text) : <span class="together">{text.map(part)}</span>,
      )}
    </p>
  );
}
