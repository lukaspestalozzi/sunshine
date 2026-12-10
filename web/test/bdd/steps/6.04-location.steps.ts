/** STEPS.md 6.4 Location: steps 25–29, 31, 32, 203, 205, 206 (30 and 204 are not on the web). */
import { dotPatchBox } from '../support/dot-patch';
import type { Access, PromptAnswer } from '../../../src/e2e/test-api';
import { given, then, unavailable, when } from '../support/define';
import {
  countHolds,
  type AccessValue,
  type AnswerValue,
  type Count,
  type Instant,
  type Position,
} from '../support/params';
import type { ScenarioWorld } from '../support/world';

/** STEPS.md 3.3 `{access}` on the web: precise and approximate are the same (WEB-13). */
function accessOf(a: AccessValue): Access {
  switch (a) {
    case 'not decided':
      return 'not-decided';
    case 'precise':
    case 'approximate':
      return 'granted';
    case 'refused':
      return 'refused';
    case 'refused for good':
      return 'refused-for-good';
    case 'precise for this session only':
      return unavailable('`precise for this session only` is an access of iOS');
  }
}

given(25, 'location is switched on/off on the device', async (w, { alt: [state] }) => {
  w.location.switchedOn = state === 'on';
  if (w.running) await w.seam((api, on) => api.world.setLocationSwitch(on), state === 'on');
});

given(26, "the app's location access is {access}", async (w, { p: [a] }) => {
  // After the launch: a change made outside the app (LOC-7).
  const access = accessOf(a as AccessValue);
  w.location.access = access;
  if (w.running) await w.seam((api, x) => api.world.setLocationAccess(x), access);
});

when(27, 'the device reports the position {position}( {accuracy})', async (w, { p: [pos, acc] }) => {
  const at = pos as Position;
  if (acc === null) unavailable('a position without an accuracy: a browser always gives one (WEB-13)');
  const accuracyM = (acc as number | undefined) ?? 10;
  if (!w.running) {
    // The app does not receive it: it only becomes the device's last known position (4.4).
    w.location.lastKnown = { at: { lat: at.lat, lon: at.lon }, accuracyM, receivedAt: await w.now() };
    w.location.lastKnownAgo = null;
    return;
  }
  await w.seam((api, [p, a]: [{ lat: number; lon: number }, number]) => api.world.reportPosition(p, a), [
    { lat: at.lat, lon: at.lon },
    accuracyM,
  ] as [{ lat: number; lon: number }, number]);
  await w.idle();
  await notePositionDot(w);
});

/** Step 235 reads what is drawn within 48 pt of the position dot at the end of the last step 27. */
async function notePositionDot(w: ScenarioWorld): Promise<void> {
  const page = w.requirePage();
  const dot = page.locator('[data-testid="position-dot"]');
  if ((await dot.count()) !== 1 || !(await dot.isVisible())) {
    w.dotPatch = null;
    return;
  }
  const b = (await dot.boundingBox())!;
  const centre = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  // Playwright's isVisible() holds for a dot outside the window too; there is nothing to read then.
  const clip = dotPatchBox(centre, w.dev);
  if (!clip) {
    w.dotPatch = null;
    return;
  }
  const shot = await w.screenshot(clip);
  w.dotPatch = { centre, image: shot.image };
}

given(28, "the device's last known position is {position}, received {duration} ago", async (w, { p: [pos, ago] }) => {
  if (w.launchCount > 0) throw new Error('step 28 is only allowed before the launch');
  const at = pos as Position;
  w.location.lastKnownAgo = { at: { lat: at.lat, lon: at.lon }, accuracyM: 10, agoMs: ago as number };
  w.location.lastKnown = null;
});

when(29, 'the user {answer} in the location permission dialog', async (w, { p: [a] }) => {
  const answers: Record<AnswerValue, PromptAnswer | null> = {
    'allows precise access': 'allow',
    'allows approximate access': 'allow',
    'allows access once': null,
    refuses: 'refuse',
    'refuses for good': 'refuse-for-good',
    'closes the prompt without deciding': 'close',
  };
  const answer = answers[a as AnswerValue];
  if (answer === null) unavailable('`allows access once` is an answer of iOS');
  await w.seam((api, x) => api.world.answerPrompt(x), answer);
});

then(
  31,
  'the location/notification permission dialog is( not) shown( with the text {text})',
  async (w, { alt: [which], opt: [not], p: [text] }) => {
    if (text !== undefined)
      unavailable("a purpose text of the permission dialog: the browser's prompt shows none of the app's (IOS-4)");
    let open: boolean;
    if (which === 'location') open = w.running ? await w.seam((api) => api.world.promptOpen(), null) : false;
    else {
      // The browser's notification prompt: open once the page asked for the permission (the
      // definitions' init script records it; no step answers it on the web).
      open = w.running
        ? await w
            .requirePage()
            .evaluate(
              () =>
                (window as unknown as { __sunshineBddNotificationPrompt?: { asked: boolean } })
                  .__sunshineBddNotificationPrompt?.asked === true,
            )
        : false;
    }
    if (open === (not as boolean)) throw new Error(`the ${which} permission dialog is ${open ? '' : 'not '}shown`);
  },
);

then(32, 'the app is( not) receiving position updates', async (w, { opt: [not] }) => {
  const receiving = w.running ? await w.seam((api) => api.world.receivingPositions(), null) : false;
  if (receiving === (not as boolean))
    throw new Error(`the app is ${receiving ? '' : 'not '}receiving position updates (LOC-15)`);
});

given(203, 'the device reports the heading {angle}', async (w, { p: [deg] }) => {
  w.location.headingDeg = deg as number;
  if (w.running) await w.seam((api, d) => api.world.reportHeading(d), deg as number);
});

then(205, "the app's request for positions asks for the platform's highest accuracy", async (w) => {
  const req = w.running ? await w.seam((api) => api.world.positionRequest(), null) : null;
  if (!req) throw new Error('the app has no running request for positions (step 32)');
  // Web: `enableHighAccuracy: true` (LOC-15).
  if (req.enableHighAccuracy !== true)
    throw new Error(`the request for positions has enableHighAccuracy ${String(req.enableHighAccuracy)}`);
});

then(
  206,
  'the app has taken {count} position/positions( between {instant} and {instant})',
  async (w, { p: [c, from, to] }) => {
    const count = c as Count;
    let taken = await w.takenPositions();
    if (from !== undefined) {
      const [a, b] = [await w.instant(from as Instant), await w.instant(to as Instant)];
      taken = taken.filter((t) => t.at >= a && t.at <= b);
    }
    if (!countHolds(count, taken.length))
      throw new Error(`the app has taken ${taken.length} positions, not ${count.text}`);
  },
);
