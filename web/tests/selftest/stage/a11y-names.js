// Steps 185 to 188: names, values, roles and actions, each the way an app may give it.
const stub = window.__stub;
const icon = '<svg aria-hidden="true" width="10" height="10"><title>gear</title><circle cx="5" cy="5" r="4"/></svg>';
// A name by aria-label over an icon, by the content, by a reference, by a label, by the title.
stub.el('settings-button').innerHTML = icon;
stub.attr('settings-button', 'aria-label', 'Settings');
stub.el('location-button').innerHTML =
  `${icon}<span style="position: absolute; width: 1px; height: 1px; overflow: hidden">My   location</span>`;
stub.el('search-clear').innerHTML = icon;
stub.el('search-back').innerHTML = icon;
const clear = document.createElement('span');
clear.id = 'clear-name';
clear.hidden = true;
clear.textContent = 'Clear';
document.body.append(clear);
stub.attr('search-clear', 'aria-labelledby', 'clear-name');
stub.attr('setting-overlay-opacity', 'id', 'opacity');
const label = document.createElement('label');
label.htmlFor = 'opacity';
label.textContent = 'Overlay opacity';
document.body.append(label);
stub.el('attribution-button').innerHTML = icon;
stub.attr('attribution-button', 'title', 'Map attribution');
stub.attr('details-toggle', 'aria-label', 'Show details');
stub.text('details-toggle', 'Details');

// Values: a slider's value text, a range input's own value, a field's text.
stub.attr('time-tape', 'aria-label', 'Timeline');
stub.attr('time-tape', 'aria-valuenow', '720');
stub.attr('time-tape', 'aria-valuetext', '12:00');
stub.el('setting-overlay-opacity').value = '60';
stub.el('search-field').value = 'eiger';
stub.attr('custom-sun-shade-cell', 'aria-valuetext', '4 pt');

// Roles: a line with one link, the heading of a page, the toggle's group.
stub.el('about-licence').innerHTML = 'Licence: <a href="#licence">Apache-2.0</a>';
stub.text('settings-title', 'Settings');

// Actions: key commands named in the accessible description.
const keys = document.createElement('span');
keys.id = 'map-keys';
keys.hidden = true;
keys.textContent = 'Zoom in: +. Zoom out: -.';
document.body.append(keys);
stub.attr('map', 'aria-label', 'Map');
stub.attr('map', 'aria-describedby', 'map-keys');
stub.attr('time-tape', 'aria-description', 'Earlier: Left arrow. Later: Right arrow.');
stub.attr('sun-panel', 'aria-description', 'Earlier and Later');
