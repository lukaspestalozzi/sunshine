// Steps 106 to 109 and 224: disabled, selected, on and off, the focus, the HTML elements.
const stub = window.__stub;
stub.attr('clear-saved-button', 'disabled', '');
stub.attr('date-button', 'aria-disabled', 'true');
stub.attr('overlay-option-sun-shade', 'aria-checked', 'true');
stub.attr('debug-switch-tiles', 'aria-checked', 'true');
// A wrapper with the test id around the one control that the user operates.
stub.el('location-notice').innerHTML = '<span>Location is off.</span> <button type="button">Settings</button>';
stub.el('about-licence').innerHTML = 'Licence: <a href="#licence">Apache-2.0</a>';
stub.el('search-field').focus();
