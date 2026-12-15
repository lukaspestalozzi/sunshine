// Icons that expose their symbol and its set (10.3), and a control that exposes the symbol it shows.
const stub = window.__stub;
const icon = (id, symbol, set = 'Material Symbols Rounded') => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '24');
  svg.setAttribute('height', '24');
  svg.setAttribute('aria-hidden', 'true');
  if (symbol !== null) svg.setAttribute('data-symbol', symbol);
  if (set !== null) svg.setAttribute('data-symbol-set', set);
  svg.innerHTML = '<circle cx="12" cy="12" r="8"/>';
  stub.el(id).append(svg);
  stub.style(id, 'height: 30px');
};
icon('settings-button', 'settings');
icon('location-button', 'my_location');
stub.attr('location-button', 'data-symbol', 'my_location');
icon('search-back', 'arrow_back');
