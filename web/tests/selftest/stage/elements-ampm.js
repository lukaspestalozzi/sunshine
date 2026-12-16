// Step 116: a clock dialog that offers AM and PM.
const dialog = window.__stub.el('time-dialog');
const choice = document.createElement('select');
choice.append(new Option('AM', 'am'), new Option('PM', 'pm'));
dialog.append(choice);
