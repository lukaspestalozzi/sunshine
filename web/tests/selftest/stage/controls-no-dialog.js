// No dialog is open: the stub's three dialogs are closed.
const stub = window.__stub;
for (const id of ['date-dialog', 'time-dialog', 'choice-dialog']) stub.el(id).close();
