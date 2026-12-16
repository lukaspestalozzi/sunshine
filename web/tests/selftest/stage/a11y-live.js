// Step 190: live regions polite and assertive, one hidden from assistive technology, one with the focus.
const stub = window.__stub;
stub.attr('offline-notice', 'role', 'status');
stub.attr('overlay-status-card', 'aria-live', 'polite');
stub.style('overlay-status-card', 'height: auto');
stub.add('overlay-notice', { parent: 'overlay-status-card', text: 'Zoom in to see sun and shade' });
stub.attr('location-notice', 'role', 'alert');
stub.attr('search-notice', 'aria-live', 'polite');
stub.attr('search-notice', 'tabindex', '-1');
stub.el('search-notice').focus();
stub.attr('slowed-notice', 'aria-live', 'polite');
stub.attr('slowed-notice', 'aria-hidden', 'true');
stub.attr('tape-progress', 'role', 'status');
stub.attr('tape-progress', 'aria-live', 'off');
