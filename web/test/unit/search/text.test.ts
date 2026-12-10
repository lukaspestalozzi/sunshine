/** The search text (SRCH-8) and name matching (SRCH-16, SRCH-18). */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { foldText, foldedWords, isBlank, normalizeText, sameName, wordsMatch } from '../../../src/core/search';

const matches = (text: string, title: string) => wordsMatch(foldedWords(text), foldedWords(title));

describe('the normalized text (SRCH-8)', () => {
  it('is trimmed, its whitespace runs one space, lower case', () => {
    expect(normalizeText(' Eiger  ')).toBe('eiger');
    expect(normalizeText('Blüemlisalp  Hütte')).toBe('blüemlisalp hütte');
    expect(normalizeText('\tGrosser\n\nMythen ')).toBe('grosser mythen');
    expect(normalizeText('ISTANBUL')).toBe('istanbul');
  });

  it('is idempotent and never has leading, trailing or double spaces', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (s) => {
        const n = normalizeText(s);
        expect(normalizeText(n)).toBe(n);
        expect(n).not.toMatch(/^\s|\s$|\s\s/);
      }),
    );
  });

  it('knows a blank field', () => {
    expect(isBlank('')).toBe(true);
    expect(isBlank('   ')).toBe(true);
    expect(isBlank(' a ')).toBe(false);
  });
});

describe('name matching (SRCH-18)', () => {
  it('needs every word of the text to begin a word of the title, in any order', () => {
    expect(matches('eig', 'Eiger')).toBe(true);
    expect(matches('nord eig', 'Eiger Nordwand')).toBe(true);
    expect(matches('ger', 'Eiger')).toBe(false);
    expect(matches('eiger x', 'Eiger')).toBe(false);
  });

  it('separates words at other characters, keeps digits in words, and matches nothing without words', () => {
    expect(matches('bern', 'Bern/Berne')).toBe(true);
    expect(matches('berne', 'Bern/Berne')).toBe(true);
    expect(matches('37', 'Höheweg 37')).toBe(true);
    expect(matches('3', 'Höheweg 37')).toBe(true);
    expect(matches('7', 'Höheweg 37')).toBe(false);
    expect(matches('--- ...', 'Eiger')).toBe(false);
    expect(matches('', 'Eiger')).toBe(false);
  });

  it('ignores marks on letters and folds case, ß, æ and ø, but ä is not ae', () => {
    expect(matches('hohe', 'Höheweg')).toBe(true);
    expect(matches('HÖHE', 'Hoheweg')).toBe(true);
    expect(matches('strasse', 'Hauptstraße')).toBe(false); // a word begins: `hauptstrasse`
    expect(matches('hauptstrasse', 'Hauptstraße')).toBe(true);
    expect(matches('aero', 'Ærø')).toBe(true);
    expect(matches('soren', 'Søren')).toBe(true);
    expect(matches('hoeheweg', 'Höheweg')).toBe(false);
    expect(foldText('Ærø')).toBe('aero');
    expect(foldText('ÉCOLE')).toBe('ecole');
  });

  it('folds idempotently', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (s) => {
        expect(foldText(foldText(s))).toBe(foldText(s));
      }),
    );
  });

  it('compares names for merging ignoring case, marks and runs of spaces (SRCH-16)', () => {
    expect(sameName('Eigergletscher', 'eigergletscher')).toBe(true);
    expect(sameName('Höheweg', 'Hoheweg')).toBe(true);
    expect(sameName('Schynige  Platte', 'Schynige Platte')).toBe(true);
    expect(sameName('Eiger', 'Eiger Nordwand')).toBe(false);
  });
});
