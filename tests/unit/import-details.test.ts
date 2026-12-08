import { expect, it } from 'vitest';
import { addTranslation, detectLanguage, inspectImport, languageCode, translationId, validateTranslation, withBookNames } from '../../src/lib/data/import-details';
import { readHeader } from '../../src/lib/pipeline/usfm';
import type { TranslationInfo } from '../../src/lib/pipeline/types';

const file = (word: string, header = '', name = 'book.usfm') => ({ name, text: `\\id PHM\n${header}\n\\c 1\n\\v 1 \\zaln-s |x-content="Ἰησοῦ"\\*\\w ${word}|x-occurrence="1"\\w*\\zaln-e\\*` });
const hindi: TranslationInfo = { id: 'hi-irv-hindi', name: 'IRV Hindi', shortName: 'IRV Hindi', language: 'hi', licence: 'CC BY-SA 4.0', attribution: 'Publisher', sources: { NT: ['grc-tr', 'grc-ugnt'] } };

it('detects translation script without treating alignment source words as the language', () => {
  expect(detectLanguage(file('கிறிஸ்து')).code).toBe('ta');
  expect(detectLanguage(file('యేసు')).code).toBe('te');
  expect(detectLanguage(file('Jesus')).code).toBeUndefined();
  expect(detectLanguage(file('येशु')).candidates).toEqual(['hi', 'mr', 'ne', 'sa']);
  expect(detectLanguage(file('येशु')).code).toBeUndefined();
});

it('uses explicit language metadata, names and filename codes', () => {
  expect(detectLanguage(file('येशु', '\\rem Language: hin')).code).toBe('hi');
  expect(detectLanguage(file('येशु', '\\rem Marathi IRV')).code).toBe('mr');
  expect(detectLanguage(file('येशु', '', 'hi_irv_phm.usfm')).code).toBe('hi');
  expect(languageCode('Hindi')).toBe('hi');
  expect(languageCode('Zeme Naga')).toBe('nzm');
  expect(detectLanguage(file('word', '\\id PHM Zeme Naga')).code).toBe('nzm');
});

it('identifies mixed languages and reads the supplied book and rights details', () => {
  const result = inspectImport([file('கிறிஸ்து'), file('యేసు', '\\h ఫిలేమోను\n\\rem Licence: CC BY 4.0\n\\rem Publisher: Example')]);
  expect(result.languages).toEqual(['ta', 'te']);
  expect(result.language).toBe('');
  expect(result.books[1]).toMatchObject({ id: 'PHM', name: 'ఫిలేమోను' });
  const single = inspectImport([file('येशु', '\\rem Language: hi\n\\rem Licence: CC BY 4.0\n\\rem Publisher: Example')]);
  expect(single).toMatchObject({ licence: 'CC BY 4.0', attribution: 'Example' });
});

it('persists corrected book names in both alignment and semantic files', () => {
  const aligned = file('येशु', '\\toc2 Old name');
  const semantic = { ...aligned, name: 'PHM.semantic.usfm', text: aligned.text + '\n\\zsem-s |x-id="x"\\*' };
  const result = withBookNames([aligned, semantic], { PHM: 'फिलेमोन' });
  expect(result.map((f) => readHeader(f.text).toc2)).toEqual(['फिलेमोन', 'फिलेमोन']);
  expect(result[0].text).toContain('\\zaln-s');
});

it('requires confirmed rights details and creates safe translation identifiers', () => {
  expect(translationId('hi', 'IRV Hindi')).toBe('hi-irv-hindi');
  expect(translationId('ta', 'தமிழ் ஒன்று')).not.toBe(translationId('ta', 'தமிழ் இரண்டு'));
  expect(() => validateTranslation(hindi)).not.toThrow();
  expect(() => validateTranslation({ ...hindi, licence: '' })).toThrow(/licence/);
  expect(() => validateTranslation({ ...hindi, name: 'ZBP', shortName: 'ZBP', id: 'nzm-zbp', language: 'nzm' })).not.toThrow();
  expect(() => validateTranslation({ ...hindi, id: 'unrecognised language-zbp', language: 'unrecognised language' })).toThrow(/language was not recognised/);
  expect(() => validateTranslation({ ...hindi, attribution: '' })).toThrow(/publisher/);
  expect(() => validateTranslation({ ...hindi, id: '../bad' })).toThrow();
  expect(() => validateTranslation({ ...hindi, language: 'unknown' })).toThrow(/language/);
});

it('preserves the current repository catalog and rejects translation identity collisions', () => {
  const catalog = { translations: [], sources: [{ id: 'source' }], custom: 'keep' };
  const updated = addTranslation(catalog, hindi);
  expect(updated).toMatchObject({ translations: [hindi], custom: 'keep', sources: catalog.sources });
  expect(catalog.translations).toHaveLength(0);
  expect(addTranslation(updated, hindi)).toBe(updated);
  expect(() => addTranslation(updated, { ...hindi, language: 'mr' })).toThrow(/different translation/);
});
