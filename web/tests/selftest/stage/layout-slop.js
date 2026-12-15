// Two buttons 10 pt apart whose touch targets, grown by 12 pt each, overlap (steps 129 and 229).
const stub = window.__stub;
for (const id of [
  'coordinates-label',
  'settings-button',
  'location-button',
  'attribution-button',
  'overlay-toggle',
  'overlay-status-card',
  'attribution',
  'first-run-hint',
  'debug-box',
  'sun-panel',
  'offline-notice',
  'slowed-notice',
]) {
  stub.show(id, false);
}
stub.show('settings-button', true);
stub.show('location-button', true);
stub.style(
  'settings-button',
  'position: fixed; left: 20px; top: 20px; width: 24px; height: 24px; min-width: 0; background: #FFF',
);
stub.style(
  'location-button',
  'position: fixed; left: 54px; top: 20px; width: 24px; height: 24px; min-width: 0; background: #FFF',
);
const style = document.createElement('style');
style.textContent =
  '#stub [data-testid="settings-button"]::before, #stub [data-testid="location-button"]::before { content: ""; position: absolute; inset: -12px; }';
document.head.append(style);
