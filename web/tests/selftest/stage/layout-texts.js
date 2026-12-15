// Texts that are shown whole: one that wraps, one in an element that scrolls, and the debug box, whose
// lines that do not fit count as given way.
const stub = window.__stub;
stub.text('sunshine-headline', 'Sunshine 10:09–14:51, 15:11–15:52 and a long text that wraps where it does not fit');
stub.style(
  'sunshine-headline',
  'position: fixed; left: 8px; top: 100px; width: 120px; height: auto; font: 16px/1.4 sans-serif',
);
stub.text('details-altitude', 'Altitude 568 m, far down in a list that scrolls');
stub.style('details', 'position: fixed; left: 200px; top: 100px; width: 150px; height: 40px; overflow: auto');
stub.el('details').append(stub.el('details-altitude'));
stub.style('details-altitude', 'margin-top: 100px; height: auto');
stub.text('debug-box', 'Timings 12.5 ms 0123456789 a line that does not fit');
stub.style(
  'debug-box',
  'position: fixed; left: 8px; top: 300px; width: 60px; height: 12px; overflow: hidden; white-space: nowrap',
);
