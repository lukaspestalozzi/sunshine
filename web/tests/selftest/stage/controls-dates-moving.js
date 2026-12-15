// After controls-dates: the month buttons move with the month, as they do beside a heading whose width
// follows the month's name.
const heading = window.__stub.el('date-dialog').querySelector('h2');
heading.style.cssText = 'display: inline-block; margin: 0';
const place = () => {
  heading.style.width = `${40 + Number(heading.textContent.slice(5, 7)) * 7}px`;
};
place();
new MutationObserver(place).observe(heading, { childList: true, characterData: true, subtree: true });
