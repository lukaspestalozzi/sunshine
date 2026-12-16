// The pattern notation of STEPS.md 3.1 and its matcher. Trust-critical (QA-8).
//
// A pattern is a sequence of literal text, `{type}` parameters, `a/b` alternative words and
// `( … )` optional parts. A step text matches when the whole text can be read as the pattern, with
// every parameter read by its type (lib/types.mjs). The matcher tries every reading: it never
// commits to the first alternative that fits.

const ALT_WORD = /[^\s/(){},]+(?:\/[^\s/(){},]+)+/g;

/** Parses a pattern into nodes: lit, alt, opt, param. Throws on a malformed pattern. */
export function parsePattern(src) {
  let i = 0;
  function seq(depth) {
    const nodes = [];
    let lit = '';
    const flush = () => {
      if (lit === '') return;
      let last = 0;
      for (const m of lit.matchAll(ALT_WORD)) {
        if (m.index > last) nodes.push({ t: 'lit', s: lit.slice(last, m.index) });
        nodes.push({ t: 'alt', words: m[0].split('/') });
        last = m.index + m[0].length;
      }
      if (last < lit.length) nodes.push({ t: 'lit', s: lit.slice(last) });
      lit = '';
    };
    while (i < src.length) {
      const c = src[i];
      if (c === '{') {
        const end = src.indexOf('}', i);
        if (end < 0) throw new Error(`pattern "${src}": "{" without "}"`);
        const name = src.slice(i + 1, end);
        if (!/^[a-z]+(?:-[a-z]+)*$/.test(name)) throw new Error(`pattern "${src}": bad parameter "{${name}}"`);
        flush();
        nodes.push({ t: 'param', name });
        i = end + 1;
      } else if (c === '(') {
        flush();
        i++;
        const inner = seq(depth + 1);
        if (src[i] !== ')') throw new Error(`pattern "${src}": "(" without ")"`);
        i++;
        if (inner.length === 0) throw new Error(`pattern "${src}": empty optional part`);
        nodes.push({ t: 'opt', nodes: inner });
      } else if (c === ')') {
        if (depth === 0) throw new Error(`pattern "${src}": ")" without "("`);
        flush();
        return nodes;
      } else if (c === '}') {
        throw new Error(`pattern "${src}": "}" without "{"`);
      } else {
        lit += c;
        i++;
      }
    }
    flush();
    if (depth > 0) throw new Error(`pattern "${src}": "(" without ")"`);
    return nodes;
  }
  const nodes = seq(0);
  if (nodes.length === 0) throw new Error('empty pattern');
  return nodes;
}

/** The parameter names of a pattern, in order, those of optional parts included. */
export function paramNames(nodes) {
  const out = [];
  for (const n of nodes) {
    if (n.t === 'param') out.push(n.name);
    else if (n.t === 'opt') out.push(...paramNames(n.nodes));
  }
  return out;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

function coarseSource(nodes) {
  return nodes
    .map((n) => {
      if (n.t === 'lit') return escapeRe(n.s);
      if (n.t === 'alt') return `(?:${n.words.map(escapeRe).join('|')})`;
      if (n.t === 'opt') return `(?:${coarseSource(n.nodes)})?`;
      return '.+?';
    })
    .join('');
}

/** A regular expression that accepts every text the pattern accepts (and more). */
export function coarseRegExp(nodes) {
  return new RegExp(`^${coarseSource(nodes)}$`, 'su');
}

/** The literal text every match starts with, and the one every match ends with. */
export function literalEnds(nodes) {
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  return { prefix: first.t === 'lit' ? first.s : '', suffix: last.t === 'lit' ? last.s : '' };
}

/**
 * Every way to read text from pos as the nodes: [end, captures] pairs. A capture is
 * { type, text } for a parameter, { alt } for a chosen alternative, { opt: true|false }.
 */
export function matchNodes(nodes, types, text, pos) {
  let states = [[pos, []]];
  for (const n of nodes) {
    const next = [];
    for (const [p, caps] of states) {
      if (n.t === 'lit') {
        if (text.startsWith(n.s, p)) next.push([p + n.s.length, caps]);
      } else if (n.t === 'alt') {
        for (const w of n.words) {
          if (text.startsWith(w, p)) next.push([p + w.length, [...caps, { alt: w }]]);
        }
      } else if (n.t === 'opt') {
        next.push([p, [...caps, { opt: false }]]);
        for (const [e, inner] of matchNodes(n.nodes, types, text, p)) {
          if (e > p) next.push([e, [...caps, { opt: true }, ...inner]]);
        }
      } else {
        const type = types[n.name];
        if (!type) throw new Error(`unknown parameter type {${n.name}}`);
        for (const e of type(text, p)) {
          if (e > p) next.push([e, [...caps, { type: n.name, text: text.slice(p, e) }]]);
        }
      }
    }
    states = next;
    if (states.length === 0) break;
  }
  return states;
}

/** The distinct readings of the whole text as the pattern: a list of capture lists. */
export function matchWhole(nodes, types, text) {
  const seen = new Set();
  const out = [];
  for (const [end, caps] of matchNodes(nodes, types, text, 0)) {
    if (end !== text.length) continue;
    const key = JSON.stringify(caps);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(caps);
  }
  return out;
}

/** The end positions of every reading of a sub-pattern (used by the types). */
export function subPattern(src, types) {
  const nodes = parsePattern(src);
  return (text, pos) => [...new Set(matchNodes(nodes, types, text, pos).map(([e]) => e))];
}
