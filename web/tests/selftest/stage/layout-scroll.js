// Scrolling: `#sun-panel` holds a part that scrolls and is scrolled by 30 pt; the content of `#details`
// fits; `#debug-box` cuts off what does not fit.
const stub = window.__stub;
const tall = (height) => {
  const element = document.createElement('div');
  element.style.cssText = `height: ${height}px; background: #E1E6EB`;
  return element;
};
stub.style('sun-panel', 'position: fixed; left: 8px; top: 100px; width: 200px; height: auto; background: #FFF');
const part = document.createElement('div');
part.style.cssText = 'height: 60px; overflow: auto';
part.append(tall(300));
stub.el('sun-panel').append(part);
part.scrollTop = 30;
stub.style('details', 'position: fixed; left: 220px; top: 100px; width: 100px; height: 80px; overflow: auto');
stub.el('details').append(tall(40));
stub.style('debug-box', 'position: fixed; left: 220px; top: 300px; width: 100px; height: 40px; overflow: hidden');
stub.el('debug-box').append(tall(200));
