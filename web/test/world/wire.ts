/**
 * The documented model of Chromium's request on the wire (architecture section 4, NET-2), for the
 * request log: which headers a `fetch` carries besides the browser's constant ones, and whether a
 * CORS preflight precedes it (Fetch standard: a cross-origin `cors` request needs one when it sets
 * a header that is not CORS-safelisted or uses a method other than GET, HEAD or POST).
 *
 * - `Referer`: by the referrer policy of the request, else of the page (a `<meta name="referrer">`),
 *   else Chromium's default `strict-origin-when-cross-origin`: across origins only the page's origin
 *   (with a trailing slash), and nothing from https to http.
 * - `Origin`: on every cross-origin `cors` request.
 * - Cache modes: `no-store` and `reload` add `Pragma: no-cache` and `Cache-Control: no-cache`;
 *   `no-cache` adds `Cache-Control: max-age=0`.
 * - The HTTP cache adds `If-None-Match` and `If-Modified-Since` when it revalidates.
 *
 * Header names are lower case.
 */

const SAFELISTED_REQUEST_HEADERS = new Set(['accept', 'accept-language', 'content-language', 'content-type', 'range']);

export interface WireInput {
  readonly url: string;
  readonly pageUrl: string;
  readonly method: string;
  readonly mode: string;
  readonly cache: string;
  readonly referrerPolicy: string;
  readonly appHeaders: Readonly<Record<string, string>>;
  readonly conditional: Readonly<Record<string, string>>;
}

export function wireRequest(input: WireInput): { headers: Record<string, string>; preflight: boolean } {
  const target = new URL(input.url);
  const page = new URL(input.pageUrl);
  const crossOrigin = target.origin !== page.origin;
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(input.appHeaders)) headers[name.toLowerCase()] = value;

  const referer = refererFor(input.referrerPolicy || 'strict-origin-when-cross-origin', page, target);
  if (referer !== null) headers.referer = referer;
  if (crossOrigin && input.mode === 'cors') headers.origin = page.origin;

  if (input.cache === 'no-store' || input.cache === 'reload') {
    headers.pragma = 'no-cache';
    headers['cache-control'] = 'no-cache';
  } else if (input.cache === 'no-cache') {
    headers['cache-control'] = 'max-age=0';
  }
  Object.assign(headers, input.conditional);

  const simpleMethod = ['GET', 'HEAD', 'POST'].includes(input.method.toUpperCase());
  const customHeader = Object.keys(input.appHeaders).some((n) => !SAFELISTED_REQUEST_HEADERS.has(n.toLowerCase()));
  const preflight = crossOrigin && input.mode === 'cors' && (!simpleMethod || customHeader);
  return { headers, preflight };
}

function refererFor(policy: string, page: URL, target: URL): string | null {
  const downgrade = page.protocol === 'https:' && target.protocol !== 'https:';
  const sameOrigin = page.origin === target.origin;
  const origin = `${page.origin}/`;
  const full = `${page.origin}${page.pathname}${page.search}`;
  switch (policy) {
    case 'no-referrer':
      return null;
    case 'no-referrer-when-downgrade':
      return downgrade ? null : full;
    case 'origin':
      return origin;
    case 'origin-when-cross-origin':
      return sameOrigin ? full : origin;
    case 'same-origin':
      return sameOrigin ? full : null;
    case 'strict-origin':
      return downgrade ? null : origin;
    case 'unsafe-url':
      return full;
    default:
      // strict-origin-when-cross-origin
      if (sameOrigin) return full;
      return downgrade ? null : origin;
  }
}

/** The page's own referrer policy, from a `<meta name="referrer">`, or '' for the default. */
export function pageReferrerPolicy(doc: Document): string {
  return doc.querySelector('meta[name="referrer" i]')?.getAttribute('content')?.trim().toLowerCase() ?? '';
}
