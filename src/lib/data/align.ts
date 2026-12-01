/**
 * Alignment units: what the interlinear draws.
 *
 * A verse is drawn as a sequence of units, one per alignment group, instead of one column per
 * word. Each unit says how many source words stand for how many translation words:
 *
 *   1:1  one source word   → one translation word
 *   1:N  one source word   → several translation words
 *   N:1  several source    → one translation word
 *   N:M  several source    → several translation words
 *   1:0  a source word with no translation word      (shown as 1:∅)
 *   0:1  a translation word with no source word      (shown as ∅:1)
 *
 * Counts are always written source:target, in either reading order. Pure functions, no Svelte.
 */
import type { SourceWord, TargetWord, Verse } from '../pipeline/types';
import type { LoadedBook } from './loader';
import { refParts } from './loader';
import { SUPPORT, type UiLang } from '../i18n/labels';

export type Order = 'target' | 'source';
export type AlignType = '1:1' | '1:N' | 'N:1' | 'N:M' | '1:0' | '0:1';
export const ALIGN_TYPES: AlignType[] = ['1:1', '1:N', 'N:1', 'N:M', '1:0', '0:1'];

/** A translation word in a unit. */
export interface TCell { key: string; text: string }
/** A source word in a unit, with its own transliteration, gloss, Strong's and morphology. */
export interface SCell { key: string; w: string; tr: string; gl: string; st: string; mo: string }

export interface AlignUnit {
  id: string;
  type: AlignType;
  /** size of the whole alignment group (a unit may show only part of a discontiguous group) */
  nSrc: number;
  nTgt: number;
  tgt: TCell[];
  src: SCell[];
  /**
   * A later part of a group already shown in this verse (its words are not adjacent in the
   * order being read): the other side is repeated, muted, so the link stays visible.
   */
  cont: boolean;
  /** keys the arrow keys step through, in reading order */
  nav: string[];
  crossTo?: string;       // verse the other side sits in, when different (short label)
  crossRef?: string;      // the same verse as "c:v"
  units: string[];        // semantic units touched
  finding: boolean;
  /** for ∅:1 — why the translation has the word (e.g. "Required by the grammar") */
  note?: string;
  br?: boolean;           // a paragraph break precedes the unit (translation order)
}

export function alignType(nSrc: number, nTgt: number): AlignType {
  if (!nTgt) return '1:0';
  if (!nSrc) return '0:1';
  if (nSrc === 1) return nTgt === 1 ? '1:1' : '1:N';
  return nTgt === 1 ? 'N:1' : 'N:M';
}

/** "2:1", "1:∅", "∅:1" — the actual counts of a unit's group. */
export function alignCount(u: Pick<AlignUnit, 'nSrc' | 'nTgt'>): string {
  return `${u.nSrc || '∅'}:${u.nTgt || '∅'}`;
}

function shortRef(ref: string, from: string): string {
  return refParts(ref)[0] === refParts(from)[0] ? String(refParts(ref)[1]) : ref;
}
const tRef = (k: string) => k.slice(0, k.lastIndexOf('.'));
const sRef = (k: string) => k.split('#')[0];

function sCell(key: string, s: SourceWord): SCell {
  return { key: `s:${key}`, w: s.w, tr: s.tr, gl: s.gl, st: s.st, mo: s.mo };
}
function tText(t: TargetWord): string {
  return (t.pre ?? '') + t.w + (t.post ?? '');
}
function supportNote(t: TargetWord, ui: UiLang): string | undefined {
  if (!t.sup) return undefined;
  return '+ ' + (SUPPORT[t.sup.s]?.[ui] ?? t.sup.s.replace(/_/g, ' ').toLowerCase());
}

/**
 * Put the units of words that have nothing on the reading side (a source word without a
 * translation word, when reading the translation; and the reverse) where they belong: right
 * after the unit that shows the word before them on their own side, else at the verse start.
 */
function insertOrphans<W>(
  out: AlignUnit[],
  words: W[],
  isOrphan: (w: W) => boolean,
  cellKey: (w: W, k: number) => string,
  make: (w: W, k: number) => AlignUnit
): void {
  const placed = new Map<number, AlignUnit>();
  words.forEach((w, k) => {
    if (!isOrphan(w)) return;
    let at = -1;
    for (let p = k - 1; p >= 0 && at < 0; p--) {
      const prev = placed.get(p);
      if (prev) at = out.indexOf(prev);
      else if (!isOrphan(words[p])) {
        const key = cellKey(words[p], p);
        at = out.findIndex((u) => !u.cont && (u.src.some((c) => c.key === key) || u.tgt.some((c) => c.key === key)));
      }
    }
    const unit = make(w, k);
    out.splice(at + 1, 0, unit);
    placed.set(k, unit);
  });
}

/** Units of a verse in translation order (reverse interlinear). */
function targetUnits(book: LoadedBook, v: Verse, ui: UiLang): AlignUnit[] {
  const ref = `${v.c}:${v.v}`;
  const out: AlignUnit[] = [];
  const seen = new Set<string>();
  const aligned = (w: TargetWord) => !!w.grp && w.src.length > 0;
  for (let k = 0; k < v.w.length; ) {
    const first = v.w[k];
    let end = k + 1;
    if (aligned(first)) while (end < v.w.length && v.w[end].grp === first.grp && !v.w[end].br) end++;
    const run = v.w.slice(k, end);
    const tgt = run.map((w, j) => ({ key: `t:${ref}.${k + j + 1}`, text: tText(w) }));
    const units = [...new Set(run.map((w) => w.unit).filter((x): x is string => !!x))];
    const base = { tgt, nav: tgt.map((c) => c.key), units, finding: units.some((u) => book.unit(u)?.finding), br: first.br };
    if (!aligned(first)) {
      out.push({ ...base, id: tgt[0].key, type: '0:1', nSrc: 0, nTgt: 1, src: [], cont: false, note: supportNote(first, ui) });
    } else {
      const src = first.src.map((key) => [key, book.source(key)] as const).filter((x): x is readonly [string, SourceWord] => !!x[1]);
      const nTgt = src[0]?.[1].tgt.length || run.length;
      const other = first.src.map(sRef).find((r) => r !== ref);
      // keyed by the source words, not the group id: a file may align the same source words
      // from two separate groups, and their second appearance is a continuation all the same
      const srcKey = first.src.join(' ');
      const cont = seen.has(srcKey);
      seen.add(srcKey);
      out.push({
        ...base, id: tgt[0].key, type: alignType(src.length, nTgt), nSrc: src.length, nTgt,
        src: src.map(([key, s]) => sCell(key, s)), cont,
        crossTo: other ? shortRef(other, ref) : undefined, crossRef: other
      });
    }
    k = end;
  }
  // source words of this verse that no translation word renders
  insertOrphans(
    out, v.s,
    (s) => !s.grp || !s.tgt.length,
    (s) => `s:${ref}#${s.i}`,
    (s) => {
      const cell = sCell(`${ref}#${s.i}`, s);
      const units = s.units ?? [];
      return { id: cell.key, type: '1:0', nSrc: 1, nTgt: 0, tgt: [], src: [cell], cont: false, nav: [cell.key], units, finding: units.some((u) => book.unit(u)?.finding) };
    }
  );
  return out;
}

/** Units of a verse in source order (interlinear). */
function sourceUnits(book: LoadedBook, v: Verse, ui: UiLang): AlignUnit[] {
  const ref = `${v.c}:${v.v}`;
  const out: AlignUnit[] = [];
  const seen = new Set<string>();
  const aligned = (s: SourceWord) => !!s.grp && s.tgt.length > 0;
  for (let k = 0; k < v.s.length; ) {
    const first = v.s[k];
    let end = k + 1;
    if (aligned(first)) while (end < v.s.length && v.s[end].grp === first.grp) end++;
    const run = v.s.slice(k, end);
    const src = run.map((s) => sCell(`${ref}#${s.i}`, s));
    const units = [...new Set(run.flatMap((s) => s.units ?? []))];
    const base = { src, nav: src.map((c) => c.key), units, finding: units.some((u) => book.unit(u)?.finding) };
    if (!aligned(first)) {
      out.push({ ...base, id: src[0].key, type: '1:0', nSrc: 1, nTgt: 0, tgt: [], cont: false });
    } else {
      const tgt = first.tgt.map((key) => [key, book.target(key)] as const).filter((x): x is readonly [string, TargetWord] => !!x[1]);
      const nSrc = tgt[0]?.[1].src.length || run.length;
      const other = first.tgt.map(tRef).find((r) => r !== ref);
      const cont = seen.has(first.grp!);
      seen.add(first.grp!);
      out.push({
        ...base, id: src[0].key, type: alignType(nSrc, tgt.length), nSrc, nTgt: tgt.length,
        tgt: tgt.map(([key, t]) => ({ key: `t:${key}`, text: t.w })), cont,
        crossTo: other ? shortRef(other, ref) : undefined, crossRef: other
      });
    }
    k = end;
  }
  // translation words of this verse that stand for no source word
  insertOrphans(
    out, v.w,
    (w) => !w.grp || !w.src.length,
    (_w, k) => `t:${ref}.${k + 1}`,
    (w, k) => {
      const cell = { key: `t:${ref}.${k + 1}`, text: w.w };
      const units = w.unit ? [w.unit] : [];
      return {
        id: cell.key, type: '0:1', nSrc: 0, nTgt: 1, tgt: [cell], src: [], cont: false, nav: [cell.key], units,
        finding: units.some((u) => book.unit(u)?.finding), note: supportNote(w, ui)
      };
    }
  );
  return out;
}

export function verseUnits(book: LoadedBook, v: Verse, order: Order, ui: UiLang): AlignUnit[] {
  return order === 'target' ? targetUnits(book, v, ui) : sourceUnits(book, v, ui);
}

/** How many alignment groups of each type a list of units holds (parts of one group count once). */
export function alignCounts(units: AlignUnit[]): Record<AlignType, number> {
  const out: Record<AlignType, number> = { '1:1': 0, '1:N': 0, 'N:1': 0, 'N:M': 0, '1:0': 0, '0:1': 0 };
  for (const u of units) if (!u.cont) out[u.type]++;
  return out;
}
