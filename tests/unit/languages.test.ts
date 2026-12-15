import { expect, it } from 'vitest';
import { WORLD_LANGUAGES, searchLanguages, resolveLanguage, isKnownLanguage, languageDirection } from '../../src/lib/data/languages';
import { detectLanguage } from '../../src/lib/data/import-details';
import { langName } from '../../src/lib/i18n/labels';
import { textScript } from '../../src/lib/script';

it('bundles the world registry with unique registered codes', () => {
  expect(WORLD_LANGUAGES.length).toBeGreaterThan(8000);
  expect(new Set(WORLD_LANGUAGES.map((l) => l.code)).size).toBe(WORLD_LANGUAGES.length);
  for (const code of ['nzm', 'fr', 'sw', 'qu', 'ase', 'grc', 'tlh']) expect(WORLD_LANGUAGES.some((l) => l.code === code)).toBe(true);
});

it('resolves names, alternate names, labelled choices and equivalent codes', () => {
  expect(resolveLanguage('Zeme Naga')).toBe('nzm');
  expect(resolveLanguage('Zeme Naga (nzm)')).toBe('nzm');
  expect(resolveLanguage('Bangla')).toBe('bn');
  expect(resolveLanguage('Nepali')).toBe('ne');
  expect(resolveLanguage('fra')).toBe('fr');
  expect(resolveLanguage('Français')).toBe('français'); // Unrecognised names are reported, never invented as codes.
  expect(isKnownLanguage('français')).toBe(false);
  expect(isKnownLanguage('zz')).toBe(false);
  expect(isKnownLanguage('nzm')).toBe(true);
  expect(langName('nzm', 'en')).toBe('Zeme Naga');
});

it('searches all names and codes while limiting rendered options', () => {
  expect(searchLanguages('Zeme')[0]).toMatchObject({ code: 'nzm', name: 'Zeme Naga' });
  expect(searchLanguages('nzm')[0].code).toBe('nzm');
  expect(searchLanguages('Castilian')[0].code).toBe('es');
  expect(searchLanguages('Naga').length).toBeGreaterThan(10);
  expect(searchLanguages('').length).toBeLessThanOrEqual(60);
});

it('recognises explicit full language names but keeps book-code filenames from becoming languages', () => {
  expect(detectLanguage({ name: 'RUT.usfm', text: '\\id RUT\n\\rem Language: Zeme Naga\n\\c 1\n\\v 1 \\w word|x-occurrence="1"\\w*' }).code).toBe('nzm');
  expect(detectLanguage({ name: 'rut-aligned.usfm', text: '\\id RUT\n\\c 1\n\\v 1 \\w தமிழ்|x-occurrence="1"\\w*' }).code).toBe('ta');
  expect(languageDirection('Urdu')).toBe('rtl');
  expect(languageDirection('Zeme Naga')).toBe('ltr');
});

it('names the script of translation text so its own font is asked for first', () => {
  expect(textScript('മർക്കൊസ്', 'ml')).toBe('Mlym');
  expect(textScript('1 யோவான்')).toBe('Taml');
  expect(textScript('मरकुस', 'bho')).toBe('Deva');
  expect(textScript('Ruth', 'nzm')).toBeUndefined();
  // no text yet: the language's registered script, or the script subtag
  expect(textScript(undefined, 'ml')).toBe('Mlym');
  expect(textScript('', 'as')).toBe('Beng');
  expect(textScript(undefined, 'sa-Telu')).toBe('Telu');
  expect(textScript(undefined, 'nzm')).toBeUndefined();
  expect(textScript(undefined, 'ur')).toBeUndefined();
});
