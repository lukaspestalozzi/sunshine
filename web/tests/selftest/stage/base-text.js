// Elements with texts, hidden ones and one that is not there.
const stub = window.__stub;
stub.text('details-altitude', 'Altitude 568 m');
stub.text('details-sunrise', 'Sunrise 08:12');
stub.el('details-day-length').innerHTML = '<span>Day length</span> <b>8 h 25 min</b>';
stub.style('details', 'height: auto');
stub.el('details').innerHTML = '<p>Sunrise</p><p>08:12</p>';
stub.text('about-licence', window.location.origin);
stub.show('details-sunset', false);
stub.text('details-sunset', 'Sunset 16:40');
stub.style('details-civil-dusk', 'visibility: hidden');
stub.remove('details-civil-dawn');
stub.text('legend-shade', 'Twice');
stub.text('legend-unknown', 'Twice');
