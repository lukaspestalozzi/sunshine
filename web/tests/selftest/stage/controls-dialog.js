// One open dialog: `#choice-dialog` as a modal `<dialog>` that a tap on its backdrop closes. The two
// other dialogs of the stub are closed. `#sun-state` says how the choice dialog closed.
const stub = window.__stub;
for (const id of ['date-dialog', 'time-dialog']) stub.el(id).close();
const dialog = stub.el('choice-dialog');
dialog.close();
dialog.style.cssText = 'width: 200px; height: 200px; padding: 0; margin: auto; inset: 0; position: fixed';
dialog.showModal();
stub.text('sun-state', 'open');
dialog.addEventListener('click', (e) => {
  const r = dialog.getBoundingClientRect();
  const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  if (e.target === dialog && outside) {
    dialog.close();
    stub.text('sun-state', `closed by a tap at (${e.clientX}, ${e.clientY})`);
  }
});
