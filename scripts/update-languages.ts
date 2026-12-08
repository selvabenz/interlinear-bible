/** Refresh the bundled language picker from IANA; optional local registry path for reproducibility. */
import { readFileSync, writeFileSync } from 'node:fs';

const source = 'https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry';
const response = process.argv[2] ? null : await fetch(source);
if (response && !response.ok) throw new Error(`IANA registry: ${response.status}`);
const text = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : await response!.text();
const date = /^File-Date: (.+)$/m.exec(text)?.[1]?.trim();
if (!date) throw new Error('IANA registry date is missing');
const languages: [string, string, string[], string][] = [];
const aliases: Record<string, string> = {};
for (const record of text.replace(/\r/g, '').replace(/\n +/g, ' ').split('\n%%\n')) {
  const get = (field: string) => new RegExp(`^${field}: (.+)$`, 'm').exec(record)?.[1];
  if (get('Type') !== 'language') continue;
  const code = get('Subtag');
  if (!code || !/^[a-z]{2,3}$/.test(code)) continue;
  const preferred = get('Preferred-Value');
  if (preferred) { aliases[code] = preferred; continue; }
  // Retired identifiers without a replacement cannot identify a new translation.
  if (get('Deprecated')) continue;
  const names = [...record.matchAll(/^Description: (.+)$/gm)].map((m) => m[1]);
  if (!names.length) throw new Error(`Missing language name: ${code}`);
  languages.push([code, names[0], names.slice(1), get('Suppress-Script') ?? '']);
}
if (languages.length < 7000) throw new Error('Incomplete language registry');
languages.sort((a, b) => a[1].localeCompare(b[1], 'en') || a[0].localeCompare(b[0]));
writeFileSync('src/lib/data/languages.json', JSON.stringify({ source, date, languages, aliases }) + '\n');
console.log(`${languages.length} languages from IANA (${date})`);
