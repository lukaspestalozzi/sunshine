// Frames with the overlay's colours (step 239) and the layer at 60 %: the first frame blends Shade and Fog,
// as two overlays at once would; from 5 s on each frame shows only white, Shade, Fog and Hatch. `#debug-box`
// shows whether the seed asks for the colours.
const stub = window.__stub;
const { platform } = stub;
stub.style('overlay-layer', 'opacity: 0.6');
stub.text('debug-box', `record ${window.__sunshineHarness.recordOverlayColours}`);
const camera = { centre: { lat: 46.6863, lon: 7.8632 }, zoom: 12 };
const frames = [];
const draw = (overlayColours) =>
  frames.push({ seq: frames.length + 1, at: platform.clock.now(), camera, tiles: [], overlayColours });
draw({ '#FFFFFF': 100, '#3A6496': 50, '#8EA5C1': 3 });
stub.provide({ frames: (from) => frames.filter((f) => f.seq >= from) });
platform.clock.setTimeout(
  () => {
    draw({ '#FFFFFF': 100, '#3A6496': 50 });
    draw({ '#3A6496': 10, '#E1E6EB': 20, '#66717D': 20, '#E5E6EB': 1, '#8EA5C1': 0 });
  },
  5000,
  'the clean frames of the stage',
);
