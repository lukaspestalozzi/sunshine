// Answers and timers that are due at one instant, 5 s after the load. `#search-results` lists what
// happened, in the order in which it happened.
//   a   a search sent at the load, answered after 5 s
//   b   a search sent 2 s after the load, answered after 3 s
//   t1  a timer of 5 s, set before the search c
//   c   a search sent at the load, answered after 5 s
//   t2  a timer of 5 s, set after the search c
const { platform } = window.__stub;
const stub = window.__stub;
const happened = [];
const note = (word) => {
  happened.push(word);
  stub.text('search-results', happened.join(' '));
};
const search = (text) =>
  platform.net.get(`https://photon.komoot.io/api/?q=${text}`).then(
    () => note(text),
    () => note(`${text} failed`),
  );
await window.__stage({ op: 'rule', search: 'a', delayMs: 5000 });
await window.__stage({ op: 'rule', search: 'b', delayMs: 3000 });
await window.__stage({ op: 'rule', search: 'c', delayMs: 5000 });
stub.text('search-results', 'nothing yet');
search('a');
platform.clock.setTimeout(() => search('b'), 2000, 'the search b of the stage');
platform.clock.setTimeout(() => note('t1'), 5000, 'the timer t1 of the stage');
search('c');
platform.clock.setTimeout(() => note('t2'), 5000, 'the timer t2 of the stage');
