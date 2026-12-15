// Shows S at the load and the number of the load in this tab.
const stub = window.__stub;
const loads = Number(window.sessionStorage.getItem('stage-loads') ?? '0') + 1;
window.sessionStorage.setItem('stage-loads', String(loads));
stub.text('selected-time', new Date(stub.platform.clock.now()).toISOString());
stub.text('sun-state', `load ${loads} of this tab`);
