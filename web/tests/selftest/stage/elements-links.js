// Steps 111 and 112: links that open a new tab, and a button that opens one with window.open.
const stub = window.__stub;
const tab = (href, label) => `<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
stub.style('attribution-map', 'height: auto; width: 300px');
stub.el('attribution-map').innerHTML =
  `Map data: © ${tab('https://www.openstreetmap.org/copyright', 'OpenStreetMap')} | Map style: © ${tab('https://opentopomap.org', 'OpenTopoMap')}`;
stub.style('about-licence', 'height: auto; width: 200px');
stub.el('about-licence').innerHTML = `Licence: ${tab('/licence.txt', 'Apache-2.0')}`;
stub.text('now-button', 'Now');
stub.el('now-button').addEventListener('click', () => window.open('https://photon.komoot.io', '_blank', 'noopener'));
