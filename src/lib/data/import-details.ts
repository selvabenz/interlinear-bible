import type { InputFile } from '../pipeline/build';
import type { TranslationInfo } from '../pipeline/types';
import { classifyFile } from '../pipeline/classify';
import { bookInfo } from '../pipeline/books';
import { readHeader } from '../pipeline/usfm';

export const IMPORT_LANGUAGES = [
  ['ta', 'Tamil'], ['hi', 'Hindi'], ['mr', 'Marathi'], ['ne', 'Nepali'], ['sa', 'Sanskrit'],
  ['te', 'Telugu'], ['kn', 'Kannada'], ['ml', 'Malayalam'], ['bn', 'Bengali'], ['as', 'Assamese'],
  ['gu', 'Gujarati'], ['pa', 'Punjabi'], ['or', 'Odia'], ['ur', 'Urdu'], ['en', 'English'],
  ['ar', 'Arabic'], ['he', 'Hebrew']
] as const;

const aliases: Record<string, string> = {
  tam: 'ta', hin: 'hi', mar: 'mr', nep: 'ne', san: 'sa', tel: 'te', kan: 'kn', mal: 'ml',
  ben: 'bn', asm: 'as', guj: 'gu', pan: 'pa', ori: 'or', urd: 'ur', eng: 'en', ara: 'ar', heb: 'he'
};

export function languageCode(value: string): string {
  const code = value.trim().toLowerCase().replace(/_/g, '-');
  return aliases[code] ?? IMPORT_LANGUAGES.find(([, name]) => name.toLowerCase() === code)?.[0] ?? code;
}

export function validLanguage(value: string): boolean {
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(value)) return false;
  try { return !!Intl.getCanonicalLocales(value).length; } catch { return false; }
}

export function languageLabel(code: string): string {
  return IMPORT_LANGUAGES.find(([id]) => id === code)?.[1] ?? code;
}

/** Inspect translation words only: Greek/Hebrew inside alignment attributes is not language evidence. */
export function detectLanguage(file: InputFile): { code?: string; candidates: string[]; evidence: string } {
  const header = file.text.split(/\\c\s+\d/, 1)[0];
  const explicit = /\\(?:rem\s+(?:language|lang|iso(?:\s*639(?:-\d)?)?)\s*[:=]?|(?:zlang|lang))\s+([\w-]+)/i.exec(header)?.[1];
  if (explicit && validLanguage(languageCode(explicit))) {
    const code = languageCode(explicit);
    return { code, candidates: [code], evidence: 'Language recorded in the file' };
  }
  const names = IMPORT_LANGUAGES.filter(([, name]) => new RegExp(`\\b${name}\\b`, 'i').test(header + ' ' + file.name));
  if (names.length === 1) return { code: names[0][0], candidates: [names[0][0]], evidence: 'Language named in the file or filename' };
  const prefix = /(?:^|[/\\])([a-z]{2,3})[-_]/i.exec(file.name)?.[1];
  if (prefix && (aliases[prefix.toLowerCase()] || IMPORT_LANGUAGES.some(([id]) => id === prefix.toLowerCase()))) {
    const code = languageCode(prefix);
    return { code, candidates: [code], evidence: 'Language code in the filename' };
  }
  const words = [...file.text.matchAll(/\\w\s+([^|\\]*)/g)].map((m) => m[1]).join(' ');
  const scripts: [RegExp, string[]][] = [
    [/\p{Script=Tamil}/gu, ['ta']], [/\p{Script=Devanagari}/gu, ['hi', 'mr', 'ne', 'sa']],
    [/\p{Script=Telugu}/gu, ['te']], [/\p{Script=Kannada}/gu, ['kn']], [/\p{Script=Malayalam}/gu, ['ml']],
    [/\p{Script=Bengali}/gu, ['bn', 'as']], [/\p{Script=Gujarati}/gu, ['gu']],
    [/\p{Script=Gurmukhi}/gu, ['pa']], [/\p{Script=Oriya}/gu, ['or']],
    [/\p{Script=Arabic}/gu, ['ur', 'ar']], [/\p{Script=Hebrew}/gu, ['he']]
  ];
  const ranked = scripts.map(([re, candidates]) => ({ candidates, count: (words.match(re) ?? []).length })).sort((a, b) => b.count - a.count);
  const best = ranked[0];
  if (!best?.count) return { candidates: [], evidence: 'Choose the language; it is not recorded in the file' };
  return { code: best.candidates.length === 1 ? best.candidates[0] : undefined, candidates: best.candidates,
    evidence: best.candidates.length === 1 ? 'Suggested from the translation’s script; please confirm' : 'These languages share a script; please choose yours' };
}

export function inspectImport(files: InputFile[]) {
  const aligned = files.filter((f) => classifyFile(f.name, f.text).role === 'aligned');
  const books = aligned.map((f) => {
    const id = classifyFile(f.name, f.text).book ?? '';
    const h = readHeader(f.text);
    return { id, name: h.toc2 || h.h || bookInfo(id)?.en || '', file: f.name, language: detectLanguage(f) };
  });
  const languages = [...new Set(books.flatMap((b) => b.language.code ? [b.language.code] : []))];
  const candidates = [...new Set(books.flatMap((b) => b.language.candidates))];
  const header = aligned[0]?.text.split(/\\c\s+\d/, 1)[0] ?? '';
  const field = (label: string) => new RegExp(`\\\\rem\\s+(?:${label})\\s*[:=]\\s*([^\\n]+)`, 'i').exec(header)?.[1]?.trim() ?? '';
  return { books, languages, candidates, language: languages.length === 1 ? languages[0] : '',
    licence: field('licen[cs]e'), attribution: field('attribution|publisher|copyright'),
    irv: aligned.some((f) => /\birv\b|Indian Revised Version|IRV[A-Z]/i.test(f.name + ' ' + f.text.split(/\\c\s+\d/, 1)[0])) };
}

export function translationId(language: string, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
  let hash = 2166136261;
  for (const character of name.trim().normalize('NFC')) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  const suffix = /[^\x00-\x7F]/.test(name) ? `-${(hash >>> 0).toString(36)}` : '';
  return `${language}-${slug || 'bible'}${suffix}`;
}

export function validateTranslation(t: TranslationInfo): void {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t.id) || t.id.length > 80) throw new Error('Please use a shorter translation name.');
  if (!validLanguage(t.language)) throw new Error('Choose a language or enter its language code.');
  if (![t.name, t.shortName, t.licence, t.attribution].every((s) => s?.trim()))
    throw new Error('Please enter the translation name, licence and publisher / copyright holder.');
  if (t.url && !/^https?:\/\//i.test(t.url)) throw new Error('The licence link must start with https:// or http://.');
}

/** Persist confirmed names in the USFM itself, so preview, publishing and future builds agree. */
export function withBookNames(files: InputFile[], names: Record<string, string>): InputFile[] {
  return files.map((f) => {
    const c = classifyFile(f.name, f.text);
    if (!c.book || !['aligned', 'semantic'].includes(c.role) || !names[c.book]?.trim()) return f;
    const name = names[c.book].replace(/[\r\n\\]/g, ' ').trim();
    if (readHeader(f.text).toc2 === name || (!readHeader(f.text).toc2 && readHeader(f.text).h === name)) return f;
    const text = f.text.replace(/^\\toc2[^\S\n]+[^\n]*$/gm, '');
    return { ...f, text: text.replace(/\\c\s+\d/, (m) => `\\toc2 ${name}\n${m}`) };
  });
}

/** Merge into the repository catalog, never a generated browser catalog or a stale snapshot. */
export function addTranslation<T extends { translations: TranslationInfo[] }>(catalog: T, translation: TranslationInfo): T {
  validateTranslation(translation);
  const old = catalog.translations.find((t) => t.id === translation.id);
  if (old) {
    if (old.language !== translation.language || old.name !== translation.name)
      throw new Error('A different translation already uses this name. Change the translation name and try again.');
    return catalog;
  }
  return { ...catalog, translations: [...catalog.translations, translation] };
}
