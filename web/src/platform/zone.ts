// The device's time zone (DOM-15): on the web, the browser's, as an IANA identifier.

export function deviceZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}
