// Steps 103 to 105 and 225: texts with values, lines, wrapped rows, the debug box.
const stub = window.__stub;
stub.text('sunshine-headline', 'Sunshine 10:09–14:51, 15:11–15:52');
stub.text('details-day-length', 'Day length 8 h 25 min');
stub.text('details-elevation', 'Elevation −12.5°');
stub.style('debug-box', 'height: auto; width: 380px');
stub.el('debug-box').innerHTML =
  '<div>Horizon tiles: network 207, storage 0, memory 3, unavailable 1</div>' +
  '<div>Overlay   tiles:\n memory 12</div><div>Memory used: <b>12</b> MiB<br>of 512 MiB</div><div> </div>';
// 14 characters of a monospace font in a row: the text breaks after `08:12`.
stub.style('first-run-hint-text', 'height: auto; width: 14ch; font: 16px monospace');
stub.el('first-run-hint-text').innerHTML = 'Sunrise <a href="#a">08:12</a> Sunset 16:40';
