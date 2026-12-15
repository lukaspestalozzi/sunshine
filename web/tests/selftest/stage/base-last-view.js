// Shows whether the site's storage holds the last view of Interlaken at zoom 12, in whatever form the
// app stores it: the numbers of the entries whose key starts with `sunshine.`.
const stub = window.__stub;
const numbers = [];
for (let i = 0; i < window.localStorage.length; i++) {
  const key = window.localStorage.key(i);
  if (!key.startsWith('sunshine.')) continue;
  for (const found of window.localStorage.getItem(key).match(/-?\d+(\.\d+)?/g) ?? []) numbers.push(Number(found));
}
const stored = [46.6863, 7.8632, 12].every((n) => numbers.includes(n));
stub.text('coordinates-text', stored ? 'the last view is stored' : `no last view: ${numbers.join(' ')}`);
