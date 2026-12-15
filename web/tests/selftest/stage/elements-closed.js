// Step 118: every dialog of the stub closed.
for (const id of ['date-dialog', 'time-dialog', 'choice-dialog']) window.__stub.el(id).removeAttribute('open');
