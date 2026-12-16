// Step 193: a hidden button and one that Tab skips.
const stub = window.__stub;
stub.show('date-button', false);
stub.attr('now-button', 'tabindex', '-1');
