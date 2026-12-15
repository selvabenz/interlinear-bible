/**
 * Which script the translation on screen is written in, so its own font is asked for first
 * (the data-script rules in app.css). Only scripts with a bundled font are named (src/fonts.ts);
 * anything else, Latin included, keeps the default font order.
 */
import { WORLD_LANGUAGES } from './data/languages';

const SCRIPTS: [string, RegExp][] = [
  ['Taml', /\p{Script=Tamil}/gu], ['Deva', /\p{Script=Devanagari}/gu], ['Telu', /\p{Script=Telugu}/gu],
  ['Knda', /\p{Script=Kannada}/gu], ['Mlym', /\p{Script=Malayalam}/gu], ['Beng', /\p{Script=Bengali}/gu],
  ['Gujr', /\p{Script=Gujarati}/gu], ['Guru', /\p{Script=Gurmukhi}/gu], ['Orya', /\p{Script=Oriya}/gu]
];

/**
 * The script of some translation text (a book name is enough). The text decides; a language
 * code is only a fallback for when there is no text yet, because most minor languages have no
 * script on record.
 */
export function textScript(sample: string | undefined, language?: string): string | undefined {
  let best: string | undefined, most = 0;
  for (const [code, re] of SCRIPTS) {
    const n = sample?.match(re)?.length ?? 0;
    if (n > most) [best, most] = [code, n];
  }
  if (best || sample?.trim()) return best;
  const tags = (language ?? '').toLowerCase().split('-');
  const tagged = tags.find((t, k) => k > 0 && t.length === 4);
  const known = tagged ?? WORLD_LANGUAGES.find((l) => l.code === tags[0])?.script.toLowerCase();
  return SCRIPTS.find(([code]) => code.toLowerCase() === known)?.[0];
}

/** Tell the stylesheet which script is being read. */
export function showTextScript(sample: string | undefined, language?: string): void {
  const script = textScript(sample, language);
  if (script) document.documentElement.dataset.script = script;
  else delete document.documentElement.dataset.script;
}
