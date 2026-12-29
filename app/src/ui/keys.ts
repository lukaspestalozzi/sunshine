/** Whether a key belongs to the browser or the system: with Alt and an arrow, the browser goes back (SITE-3). */
export const isOfBrowser = ({ ctrlKey, metaKey, altKey }: KeyboardEvent) => ctrlKey || metaKey || altKey;
