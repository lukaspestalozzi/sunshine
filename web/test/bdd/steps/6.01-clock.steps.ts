/** STEPS.md 6.1 Clock and time zone: steps 1–4. */
import { given, when } from '../support/define';
import { AWAIT_REQUEST_MAX_MS } from '../support/limits';
import type { DateTimeValue, Instant } from '../support/params';
import { describeRef } from '../support/requests';

given(1, 'the current time is {datetime}', async (w, { p: [dt] }) => {
  const { date, time } = dt as DateTimeValue;
  // Sets S, and so the scenario's start, in the zone the app will start in (step 2 in either order).
  w.setStart({ y: date.y, m: date.m, d: date.d, h: time.h, min: time.min, s: time.s }, time.offsetMin);
});

given(2, "the device's time zone is {zone}", async (w, { p: [zone] }) => {
  // Before the first launch: the zone the app starts in. Later: the device's zone changes now; the
  // running app keeps its zone until its next launch (DOM-15).
  w.zone = zone as string;
  if (w.running) await w.seam((api, z) => api.world.setTimeZone(z), zone as string);
});

when(3, '{duration} pass/passes', async (w, { p: [ms] }) => {
  await w.advance(ms as number);
});

when(4, 'the clock reaches {instant}', async (w, { p: [i] }) => {
  const instant = i as Instant;
  if (instant.kind === 'after') {
    // If that request has not been sent yet, S first advances until it is (at most 1 h).
    const sent = w.pick(instant.request, await w.requests()) ?? (await w.awaitRequest(instant.request));
    if (!sent)
      throw new Error(`${describeRef(instant.request)} was not sent within ${AWAIT_REQUEST_MAX_MS / 60000} min`);
    await w.advanceTo(sent.sentAt + instant.ms);
    return;
  }
  await w.advanceTo(await w.instant(instant));
});
