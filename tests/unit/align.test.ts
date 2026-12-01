import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { buildBook } from '../../src/lib/pipeline/build';
import { LoadedBook } from '../../src/lib/data/loader';
import { verseUnits, alignType, alignCount, alignCounts, type AlignUnit } from '../../src/lib/data/align';
import type { Chapter, SourceWord, TargetWord, Verse } from '../../src/lib/pipeline/types';

/*
 * Alignment units: every word of a verse appears once, grouped with what it is aligned to,
 * and each group is typed source:target (1:1, 1:N, N:1, N:M, 1:∅, ∅:1).
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const file = (p: string) => ({ name: p, text: readFileSync(join(ROOT, p), 'utf8') });

// ---------------------------------------------------------------- a small made-up verse
const S = (i: number, w: string, grp: string | undefined, tgt: number[]): SourceWord =>
  ({ i, w, tr: w, gl: `g${i}`, lm: w, lg: '', st: `G${i}`, mo: 'N', grp, tgt: tgt.map((n) => `1:1.${n}`) });
const T = (w: string, grp: string | undefined, src: number[]): TargetWord =>
  ({ w, grp, src: src.map((i) => `1:1#${i}`), st: src.map((i) => `G${i}`), mo: [] });

// source:  s1  s2  s3  s4  s5  s6  s7  s8
// groups:  a   b   b   c   -   d   d   e      (s5 has no translation word)
// target:  t1  t2  t3  t4  t5  t6  t7  t8
// groups:  a   c   c   b   -   d   d   e … e is discontiguous: t8 and t10, with t9 unaligned between
const verse: Verse = {
  c: 1, v: 1, t: '',
  s: [
    S(1, 's1', 'a', [1]), S(2, 's2', 'b', [4]), S(3, 's3', 'b', [4]), S(4, 's4', 'c', [2, 3]),
    S(5, 's5', undefined, []), S(6, 's6', 'd', [6, 7]), S(7, 's7', 'd', [6, 7]), S(8, 's8', 'e', [8, 10])
  ],
  w: [
    T('t1', 'a', [1]), T('t2', 'c', [4]), T('t3', 'c', [4]), T('t4', 'b', [2, 3]), T('t5', undefined, []),
    T('t6', 'd', [6, 7]), T('t7', 'd', [6, 7]), T('t8', 'e', [8]), T('t9', undefined, []), T('t10', 'e', [8])
  ]
};
verse.w[4].sup = { s: 'GRAMMATICALLY_REQUIRED', r: 'copula' };
const toy = new LoadedBook({ chapters: [{ c: 1, verses: 1 }], concordance: {} } as never, true, [{ c: 1, verses: [verse], units: [] }]);
const show = (u: AlignUnit) => `${alignCount(u)}${u.cont ? '+' : ''} [${u.src.map((c) => c.w).join(' ')}] [${u.tgt.map((c) => c.text).join(' ')}]`;

describe('alignment types', () => {
  it('names the six kinds, source:target', () => {
    expect(alignType(1, 1)).toBe('1:1');
    expect(alignType(1, 3)).toBe('1:N');
    expect(alignType(2, 1)).toBe('N:1');
    expect(alignType(2, 3)).toBe('N:M');
    expect(alignType(1, 0)).toBe('1:0');
    expect(alignType(0, 1)).toBe('0:1');
    expect(alignCount({ nSrc: 1, nTgt: 0 })).toBe('1:∅');
    expect(alignCount({ nSrc: 0, nTgt: 1 })).toBe('∅:1');
  });

  it('groups a verse in translation order', () => {
    expect(verseUnits(toy, verse, 'target', 'en').map(show)).toEqual([
      '1:1 [s1] [t1]',
      '1:2 [s4] [t2 t3]',          // one source word under two translation words
      '1:∅ [s5] []',               // untranslated source word, right after the word before it in the source (s4)
      '2:1 [s2 s3] [t4]',          // two source words under one translation word
      '∅:1 [] [t5]',               // translation word with no source
      '2:2 [s6 s7] [t6 t7]',       // many to many
      '1:2 [s8] [t8]',             // first part of a discontiguous group
      '∅:1 [] [t9]',
      '1:2+ [s8] [t10]'            // …its later part, marked as a continuation
    ]);
    const orphan = verseUnits(toy, verse, 'target', 'en')[2];
    expect(orphan.nav).toEqual(['s:1:1#5']);
  });

  it('groups a verse in source order', () => {
    expect(verseUnits(toy, verse, 'source', 'en').map(show)).toEqual([
      '1:1 [s1] [t1]',
      '2:1 [s2 s3] [t4]',
      '∅:1 [] [t5]',               // added word, right after the word before it in the translation (t4)
      '1:2 [s4] [t2 t3]',
      '1:∅ [s5] []',
      '2:2 [s6 s7] [t6 t7]',
      '1:2 [s8] [t8 t10]',
      '∅:1 [] [t9]'
    ]);
  });

  it('gives the reason a translation word was added', () => {
    const u = verseUnits(toy, verse, 'target', 'en').find((x) => x.tgt[0]?.text === 't5')!;
    expect(u.note).toBe('+ Required by the grammar');
  });

  it('counts groups once', () => {
    expect(alignCounts(verseUnits(toy, verse, 'target', 'en'))).toEqual({ '1:1': 1, '1:N': 2, 'N:1': 1, 'N:M': 1, '1:0': 1, '0:1': 2 });
    expect(alignCounts(verseUnits(toy, verse, 'source', 'en'))).toEqual({ '1:1': 1, '1:N': 2, 'N:1': 1, 'N:M': 1, '1:0': 1, '0:1': 2 });
  });
});

// ---------------------------------------------------------------- a real book
describe('alignment units of a published book (PHM)', () => {
  const res = buildBook({
    translation: 'ta-irv', source: 'grc-tr',
    aligned: file('content/translations/ta-irv/PHM.aligned.usfm'),
    semantic: file('content/translations/ta-irv/PHM.semantic.usfm'),
    sourceTokens: file('content/sources/grc-tr/PHM.json')
  });
  const chapters = res.chapters as Chapter[];
  const book = new LoadedBook(res.book!, false, chapters);
  const verses = chapters.flatMap((c) => c.verses);

  for (const order of ['target', 'source'] as const) {
    it(`shows every word of every verse exactly once in ${order} order`, () => {
      for (const v of verses) {
        const ref = `${v.c}:${v.v}`;
        const units = verseUnits(book, v, order, 'en');
        const main = units.flatMap((u) => (order === 'target' ? u.tgt : u.src).map((c) => c.key));
        const want = order === 'target' ? v.w.map((_, k) => `t:${ref}.${k + 1}`) : v.s.map((s) => `s:${ref}#${s.i}`);
        expect([...main].sort()).toEqual([...want].sort());
        // and the words with nothing on the reading side are there too
        const orphans = units.filter((u) => u.type === (order === 'target' ? '1:0' : '0:1')).length;
        const expected = order === 'target' ? v.s.filter((s) => !s.grp).length : v.w.filter((w) => !w.grp).length;
        expect(orphans).toBe(expected);
        expect(new Set(units.map((u) => u.id)).size).toBe(units.length);
      }
    });
  }

  it('finds all six kinds in the book, the same in both orders', () => {
    const count = (order: 'target' | 'source') => alignCounts(verses.flatMap((v) => verseUnits(book, v, order, 'en')));
    const t = count('target');
    expect(t['1:0']).toBe(res.book!.stats.sourceUnaligned);
    expect(t['0:1']).toBe(res.book!.stats.targetUnaligned);
    expect(t['1:1'] + t['1:N'] + t['N:1'] + t['N:M']).toBe(res.book!.stats.groups);
    for (const k of ['1:1', '1:N', 'N:1', 'N:M'] as const) expect(t[k]).toBeGreaterThan(0);
    // cross-verse groups are met in the verse of their source words too, so totals can only match
    // for the kinds that cannot span verses
    const s = count('source');
    expect(s['1:0']).toBe(t['1:0']);
    expect(s['0:1']).toBe(t['0:1']);
  });
});
