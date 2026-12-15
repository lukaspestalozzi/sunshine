// Two faces of the family `Layout Stub Face`, declared by `@font-face` rules with font files as `data:`
// addresses: sfnt files that hold only a `cmap` (format 4). The first maps `A`, `B`, ` ` and `°` and covers
// every code point; the second maps `′` and `C`, but covers U+2032 only.
const sfnt = (text) => {
  const codes = [...new Set([...text].map((ch) => ch.codePointAt(0)))].sort((a, b) => a - b);
  const segments = [...codes, 0xffff];
  const n = segments.length;
  const sub = new DataView(new ArrayBuffer(16 + n * 8));
  sub.setUint16(0, 4);
  sub.setUint16(2, sub.byteLength);
  sub.setUint16(6, n * 2);
  segments.forEach((c, s) => {
    sub.setUint16(14 + s * 2, c);
    sub.setUint16(16 + n * 2 + s * 2, c);
    // Glyph s + 1 for the s-th code; the last segment maps 0xFFFF to glyph 0.
    sub.setUint16(16 + n * 4 + s * 2, c === 0xffff ? 1 : (s + 1 - c) & 0xffff);
  });
  const cmapLength = 12 + sub.byteLength;
  const file = new DataView(new ArrayBuffer(12 + 16 + cmapLength));
  file.setUint32(0, 0x00010000);
  file.setUint16(4, 1);
  for (const [k, ch] of [...'cmap'].entries()) file.setUint8(12 + k, ch.charCodeAt(0));
  file.setUint32(20, 28);
  file.setUint32(24, cmapLength);
  file.setUint16(28 + 2, 1);
  file.setUint16(28 + 4, 3);
  file.setUint16(28 + 6, 1);
  file.setUint32(28 + 8, 12);
  new Uint8Array(file.buffer).set(new Uint8Array(sub.buffer), 40);
  let binary = '';
  for (const byte of new Uint8Array(file.buffer)) binary += String.fromCharCode(byte);
  return `data:font/ttf;base64,${btoa(binary)}`;
};
const style = document.createElement('style');
style.textContent =
  `@font-face { font-family: "Layout Stub Face"; src: url("${sfnt('AB °')}") format("truetype"); }\n` +
  `@font-face { font-family: "Layout Stub Face"; src: local("Layout Stub Face Missing"), url("${sfnt('′C')}"); unicode-range: U+2032; }`;
document.head.append(style);
