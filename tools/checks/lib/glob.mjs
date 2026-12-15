// The globs of docs/trust-critical-files.md. Trust-critical (QA-8).
//
// A glob names paths from the repository root, with `/` between the parts:
//   `**`  any number of whole parts, also none: `tools/spec/**` is every file under tools/spec/,
//         `**/package.json` every package.json, also the root's;
//   `*`   any run of characters inside one part, also none;
//   `?`   one character inside one part.
// Everything else stands for itself. A glob matches a path only as a whole.

/** True when the text is a glob this module reads: no empty part, `**` only as a whole part. */
export function isGlob(glob) {
  if (typeof glob !== 'string' || glob === '' || /\s/.test(glob)) return false;
  const parts = glob.split('/');
  return parts.every((p) => p !== '' && p !== '.' && p !== '..' && (p === '**' || !p.includes('**')));
}

/** The regular expression of a glob. */
export function globRegExp(glob) {
  if (!isGlob(glob)) throw new Error(`not a glob: ${glob}`);
  const parts = glob.split('/');
  let src = '';
  parts.forEach((part, k) => {
    const last = k === parts.length - 1;
    if (part === '**') {
      // `a/**` needs at least one part after a/; `**/b` and `a/**/b` may stand for no part
      src += last ? '.+' : '(?:[^/]+/)*';
      return;
    }
    src += part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]');
    if (!last) src += '/';
  });
  return new RegExp(`^${src}$`, 'u');
}

/** A function that says whether a path matches any of the globs. */
export function matcher(globs) {
  const list = globs.map(globRegExp);
  return (file) => list.some((re) => re.test(file));
}
