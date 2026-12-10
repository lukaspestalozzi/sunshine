/** STEPS.md 6.14 Stored data: steps 179 and 180 (the others are for the apps). Read through the
 *  seam's `stored`, which reads the app's own storage as the app does. */
import { then } from '../support/define';
import { countHolds, type Count } from '../support/params';

then(179, 'the app has saved {count} place/places( titled {text})', async (w, { p: [count, title] }) => {
  let places = await w.seam((api) => api.stored.savedPlaces(), null);
  if (title !== undefined) places = places.filter((p) => p.title === title);
  if (!countHolds(count as Count, places.length)) {
    throw new Error(
      `the app has saved ${places.length} such places, not ${(count as Count).text}: ${places.map((p) => p.title).join(', ')}`,
    );
  }
});

then(180, 'the app has( not) saved an answer to {text}', async (w, { p: [text], opt: [not] }) => {
  const saved = (await w.seam((api) => api.stored.savedAnswers(), null)).some((a) => a.text === text);
  if (saved === !!not) throw new Error(`the app has ${saved ? '' : 'not '}saved an answer to "${text}"`);
});
