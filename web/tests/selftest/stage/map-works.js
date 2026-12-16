// The works of 6.16 with known durations: each run of a work takes the next of its durations (the first two
// do not count), and the cold run reads tiles that the later runs hold. The horizon first asks the search
// server, so that its run waits for an answer of the world, and then asks the elevation server for the tiles
// that its cold run reports; the sun reports the same tiles without asking for them (held already); the
// altitude asks for two tiles and reports one (step 198 fails). `#details-time-zone` shows the last view, and
// `#debug-box` the mode of the page load and how many runs it has made.
const stub = window.__stub;
const { platform } = stub;
const durations = { horizon: [100, 50, 3, 9, 4, 1, 5], sun: [7, 6, 0.5, 0.4, 0.6, 0.5, 0.5] };
const COLD = ['12/2137/1445', '12/2137/1445', '13/4274/2890', '11/1068/722'];
const elevation = (key) => `https://tiles.mapterhorn.com/${key}.webp`;
const runs = {};
let total = 0;
stub.text('debug-box', `${window.__sunshineHarness.mode}, no run`);
stub.provide({
  works: {
    run: async (work, view) => {
      const n = runs[work] ?? 0;
      runs[work] = n + 1;
      total++;
      if (work === 'horizon' && n === 0) {
        await platform.net.get('https://photon.komoot.io/api/?q=works&limit=1');
        await Promise.all([...new Set(COLD)].map((key) => platform.net.get(elevation(key))));
      }
      if (work === 'altitude' && n === 0) {
        await Promise.all(['12/2137/1445', '12/2137/1446'].map((key) => platform.net.get(elevation(key))));
        return { ms: 1, tilesRead: ['12/2137/1445'] };
      }
      const { centre, zoom, widthPt, heightPt } = view.view;
      stub.text(
        'details-time-zone',
        `${view.zone} ${view.resolution} ${new Date(view.at).toISOString()} ${widthPt} × ${heightPt} pt at ${zoom} ` +
          `${centre.lat} ${centre.lon} offline ${view.offline}`,
      );
      stub.text('debug-box', `${window.__sunshineHarness.mode}, ${total} runs`);
      const list = durations[work] ?? [1];
      const ms = list[n % list.length];
      const tilesRead = n === 0 ? COLD : [];
      return { ms, tilesRead };
    },
  },
});
