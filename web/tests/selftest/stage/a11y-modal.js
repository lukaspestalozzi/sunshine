// Step 193: a modal dialog; Tab stays inside it.
const stub = window.__stub;
for (const id of ['date-dialog', 'time-dialog', 'choice-dialog']) stub.el(id).removeAttribute('open');
stub.add('date-dialog-ok', { parent: 'date-dialog', text: 'OK' });
stub.add('date-dialog-cancel', { parent: 'date-dialog', text: 'Cancel' });
stub.el('date-dialog').showModal();
