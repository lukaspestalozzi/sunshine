// `#now-button` has the focus and shows it; `#settings-button` shows no focus at all.
const stub = window.__stub;
const style = document.createElement('style');
style.textContent =
  '#stub [data-testid="now-button"]:focus { outline: 3px solid #D42A20; outline-offset: 2px; }' +
  '#stub [data-testid="settings-button"]:focus { outline: 1px solid #888; }';
document.head.append(style);
stub.style('now-button', 'position: fixed; left: 40px; top: 400px; width: 80px; height: 40px; background: #FFF');
stub.style('settings-button', 'position: fixed; left: 200px; top: 400px; width: 80px; height: 40px; background: #FFF');
stub.el('now-button').focus();
