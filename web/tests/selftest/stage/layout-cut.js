// A text that an ellipsis cuts off.
const stub = window.__stub;
stub.text('sunshine-headline', 'Sunshine 10:09–14:51, 15:11–15:52');
stub.style(
  'sunshine-headline',
  'position: fixed; left: 8px; top: 100px; width: 80px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font: 16px sans-serif',
);
