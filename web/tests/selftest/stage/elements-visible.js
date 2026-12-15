// Step 101: elements inside and outside the window, inside and outside the visible part of a scrolling
// element, covered and not covered. The layout is set first, the layers over it last.
const stub = window.__stub;
const layer = (box, css) => {
  const element = document.createElement('div');
  element.style.cssText = `position: fixed; left: ${box.left}px; top: ${box.top}px; width: ${box.width}px; height: ${box.height}px; ${css}`;
  document.body.append(element);
  return element;
};

// A round button: its corners are not its own.
stub.style('attribution-button', 'width: 48px; height: 48px; border-radius: 50%; background: #eee');
// Below the window.
stub.style('about-version', 'margin-top: 3000px');
// A scrolling element whose visible part holds one detail and not the other.
stub.style('details', 'height: 22px; overflow: auto; outline: 1px solid #888');
stub.add('details-sunrise', { parent: 'details', text: 'Sunrise 08:12' });
stub.add('details-altitude', { parent: 'details', text: 'Altitude 568 m' });
// Hidden.
stub.show('date-button', false);

// Covered by an opaque element, and by a coloured one that lets taps through.
layer(stub.el('settings-button').getBoundingClientRect(), 'background: #ccc');
layer(stub.el('location-button').getBoundingClientRect(), 'background: rgba(0, 0, 0, 0.3); pointer-events: none');
// Under an element that paints nothing: not covered.
layer(stub.el('now-button').getBoundingClientRect(), 'background: transparent');
// Something painted in the corner of the round button, outside its circle.
const round = stub.el('attribution-button').getBoundingClientRect();
layer({ left: round.left - 4, top: round.top - 4, width: 10, height: 10 }, 'background: #f00');
