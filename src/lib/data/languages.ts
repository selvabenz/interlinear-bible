import registry from './languages.json';

export const LANGUAGE_SOURCE = registry.source;
export const LANGUAGE_DATE = registry.date;
const overrides: Record<string, string> = { or: 'Odia', pa: 'Punjabi', el: 'Greek', ne: 'Nepali' };
const normalise = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const WORLD_LANGUAGES = registry.languages.map(([code, name, aliases, script]) => ({
  code: code as string, name: overrides[code as string] ?? name as string,
  aliases: [name as string, ...(aliases as string[])], script: script as string
})).sort((a, b) => a.name.localeCompare(b.name, 'en') || a.code.localeCompare(b.code));
const byCode = new Map(WORLD_LANGUAGES.map((l) => [l.code, l]));
const byName = new Map<string, Set<string>>();
for (const language of WORLD_LANGUAGES) for (const name of [language.name, ...language.aliases]) {
  const key = normalise(name);
  const codes = byName.get(key) ?? new Set<string>();
  codes.add(language.code);
  byName.set(key, codes);
}

export function resolveLanguage(value: string): string {
  const labelled = /\(([a-z]{2,3})\)\s*$/i.exec(value)?.[1]?.toLowerCase();
  if (labelled && byCode.has(labelled)) return labelled;
  const codes = byName.get(normalise(value));
  if (codes?.size === 1) return [...codes][0];
  let code = value.trim().toLowerCase().replace(/_/g, '-');
  try { code = Intl.getCanonicalLocales(code)[0]?.toLowerCase() ?? code; } catch { return code; }
  const [base, ...rest] = code.split('-');
  const preferred = (registry.aliases as Record<string, string>)[base] ?? base;
  return [preferred, ...rest].join('-');
}

export function isKnownLanguage(value: string): boolean {
  if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(value)) return false;
  try { return byCode.has(resolveLanguage(Intl.getCanonicalLocales(value)[0]).split('-')[0]); }
  catch { return false; }
}

export function worldLanguageLabel(code: string): string {
  return byCode.get(resolveLanguage(code).split('-')[0])?.name ?? code;
}

export function languageDirection(code: string): 'ltr' | 'rtl' {
  const resolved = resolveLanguage(code);
  const script = resolved.split('-').find((s) => s.length === 4) ?? byCode.get(resolved.split('-')[0])?.script ?? '';
  return ['arab', 'hebr', 'thaa', 'nkoo', 'syrc', 'adlm', 'rohg', 'samr', 'mand'].includes(script.toLowerCase()) ? 'rtl' : 'ltr';
}

const searchable = WORLD_LANGUAGES.map((l) => ({ ...l, terms: [l.code, l.name, ...l.aliases].map(normalise) }));
/** Render a small search result list instead of thousands of DOM options, including on phones. */
export function searchLanguages(query: string, max = 60) {
  const term = normalise(query.replace(/\s*\([a-z]{2,3}\)\s*$/i, ''));
  if (!term) return WORLD_LANGUAGES.slice(0, max);
  return searchable.map((l) => ({ l, score: Math.max(...l.terms.map((t) => t === term ? 3 : t.startsWith(term) ? 2 : t.includes(term) ? 1 : 0)) }))
    .filter((x) => x.score).sort((a, b) => b.score - a.score || a.l.name.localeCompare(b.l.name, 'en')).slice(0, max).map((x) => x.l);
}

/** Match registry names in header text by word spans, avoiding thousands of regular expressions. */
export function namedLanguages(text: string): string[] {
  const words = normalise(text).split(' ');
  const found = new Set<string>();
  for (let start = 0; start < words.length; start++) for (let n = 1; n <= 10 && start + n <= words.length; n++) {
    const name = words.slice(start, start + n).join(' ');
    if (name.length < 4) continue;
    const codes = byName.get(name);
    if (codes?.size === 1) found.add([...codes][0]);
  }
  return [...found];
}
