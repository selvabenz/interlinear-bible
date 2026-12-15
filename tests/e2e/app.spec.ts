import { test, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

/*
 * Smoke tests of the built app with the first published book (PHM).
 * Book-specific values (words, Strong's numbers) come from the seeded content.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 700;

/** New-language scenarios must stay new when more translations are published. */
async function withoutPublishedLanguages(page: Page, languages: string[]) {
  await page.route('**/data/catalog.json', async (route) => {
    const catalog = await (await route.fetch()).json();
    const translations = catalog.translations.filter((t: { language: string }) => !languages.includes(t.language.split('-')[0]));
    const ids = new Set(translations.map((t: { id: string }) => t.id));
    await route.fulfill({ json: { ...catalog, translations, books: catalog.books.filter((b: { translation: string }) => ids.has(b.translation)) } });
  });
}

/** The app bar's menu, and a settings group inside it. */
async function openMenu(page: Page) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(1);
}
async function openSettings(page: Page, group: 'App settings' | 'Reading settings' | 'Study settings') {
  await openMenu(page);
  await page.locator('dialog[open]').getByRole('button', { name: group }).click();
}
/** In a book on a phone, search is an icon in the app bar that opens the field. */
async function openSearch(page: Page) {
  const box = page.getByRole('searchbox');
  // wait until the app bar is drawn: on desktop the field is there, on phones the icon
  await box.or(page.getByRole('button', { name: 'Search', exact: true })).first().waitFor();
  if (!(await box.isVisible())) await page.getByRole('button', { name: 'Search', exact: true }).click();
  return box;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-init')) {
      localStorage.clear();
      sessionStorage.setItem('e2e-init', '1');
    }
  });
});

test('library lists the available book and opens the reading view', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Read the Bible word by word.' })).toBeVisible();
  const card = page.locator('article.book').filter({ hasText: 'Philemon' });
  await expect(card).toContainText('பிலேமோன்');
  await card.getByRole('link', { name: 'Read' }).click();
  await expect(page).toHaveURL(/#\/read\/ta-irv\/PHM\/GREETING/);
  await expect(page.getByRole('heading', { level: 1, name: 'Greeting' })).toBeVisible();
  const first = page.locator('.stack:has([data-key="t:1:1.1"])');
  await expect(first).toContainText('கிறிஸ்து');
  await expect(first).toContainText('Χριστοῦ');
  await expect(first).toContainText('G5547');
});

test.describe('discovering published translations', () => {
  test.use({ serviceWorkers: 'block' });

  test('the library refreshes new translations and remembers the selected Ruth edition', async ({ page }) => {
    const catalog = await (await page.request.get('/data/catalog.json')).json();
    let latest = false;
    await page.route('**/data/catalog.json', (route) => route.fulfill({
      json: latest ? catalog : { ...catalog, translations: catalog.translations.filter((t: { id: string }) => t.id === 'ta-irv'), books: catalog.books.filter((b: { translation: string }) => b.translation === 'ta-irv') }
    }));
    await page.goto('/#/');
    const picker = page.getByRole('combobox', { name: 'Translation', exact: true });
    await expect(picker).toHaveValue('ta-irv');
    await expect(picker.locator('option')).toHaveCount(1);
    latest = true;
    await page.getByRole('button', { name: 'Refresh books', exact: true }).click();
    await picker.selectOption('nzm-bible-zeme-naga');
    const ruth = page.locator('article.book').filter({ hasText: 'Ruth' });
    await expect(ruth).toBeVisible();
    await expect(page.locator('article.book').filter({ hasText: 'Philemon' })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await page.reload();
    await expect(picker).toHaveValue('nzm-bible-zeme-naga');
    await ruth.getByRole('link', { name: 'Read', exact: true }).click();
    await expect(page).toHaveURL(/read\/nzm-bible-zeme-naga\/RUT/);
    await expect(page.locator('.stack').first()).toBeVisible();
  });
});

test('reading view: word detail, layers, order and language', async ({ page }) => {
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  const word = page.locator('.stack:has([data-key="t:1:1.1"])');
  await page.locator('[data-key="t:1:1.1"]').click();
  const card = page.locator('.card-read');
  await expect(card).toContainText("Strong's entry");
  await expect(card).toContainText('noun — genitive singular masculine, title');
  await expect(card).toContainText('Also in this book');
  await expect(page).toHaveURL(/w=t%3A1%3A1\.1/);

  // layers, in Reading settings in the menu
  await expect(word).toContainText('Christou');
  await openSettings(page, 'Reading settings');
  await page.getByRole('button', { name: 'Transliteration' }).click();
  await expect(word).not.toContainText('Christou');

  // interlinear (source) order: the first stack is the first Greek word
  await page.getByRole('button', { name: 'Greek order' }).click();
  const firstSrc = page.locator('.stack:has([data-key="s:1:1#1"])');
  await expect(firstSrc).toContainText('Παῦλος');
  await expect(firstSrc).toContainText('பவுலும்');
  await page.getByRole('button', { name: 'Tamil order' }).click();

  // Tamil interface, in App settings
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'App settings' }).click();
  await page.getByRole('button', { name: 'தமிழ்', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1, name: 'வாழ்த்துரை' })).toBeVisible();
});

test('study view: rail, study marks, side or inline panel', async ({ page }) => {
  await page.goto('/#/study/ta-irv/PHM/THANKSGIVING');
  await openMenu(page);
  await page.getByRole('button', { name: 'Study tools' }).click();
  await expect(page.locator('.rail').filter({ hasText: 'Passage map' })).toBeVisible();
  await expect(page.locator('.maprow').first()).toContainText('swapped');
  const mark = page.locator('.rail .finding').first();
  await expect(mark).toBeVisible();
  await mark.click();
  if (isPhone(page)) {
    await expect(page.locator('.card-inline')).toContainText('Semantic unit');
  } else {
    await expect(page.locator('.card-panel')).toContainText('Meaning shift');
  }
});

test('search jumps to a word in another passage', async ({ page }) => {
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  await (await openSearch(page)).fill('Onesimus');
  const hit = page.locator('.hit').first();
  await expect(hit).toContainText('1:10');
  await hit.click();
  await expect(page).toHaveURL(/APPEAL/);
  await expect(page.locator('.stack.selected')).toContainText('Onesimus');
});

test('verse flags are saved on the device', async ({ page }) => {
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  await page.locator('#v1\\:2 .flagbtn').click();
  await page.getByPlaceholder('What should a reviewer look at here?').fill('Check ἀγαπητῇ vs ἀδελφῇ');
  await page.getByRole('button', { name: 'Base text', exact: true }).click();
  await page.getByRole('button', { name: 'Save flag' }).click();
  await expect(page.locator('#v1\\:2 .saved-flag')).toContainText('Check ἀγαπητῇ');
  await page.reload();
  await expect(page.locator('#v1\\:2 .saved-flag')).toContainText('Base text');
});

test('import validates files and opens the book as a local preview', async ({ page }) => {
  test.skip(isPhone(page), 'file import is checked on desktop');
  await page.goto('/#/import');
  await page.locator('input[type=file]').setInputFiles([
    join(ROOT, 'content/translations/ta-irv/PHM.aligned.usfm'),
    join(ROOT, 'content/translations/ta-irv/PHM.semantic.usfm'),
    join(ROOT, 'content/sources/grc-tr/PHM.json')
  ]);
  await expect(page.locator('table.files tr')).toHaveCount(3);
  await page.getByRole('button', { name: 'Check files' }).click();
  const result = page.locator('.result').first();
  await expect(result).toContainText('Ready');
  await expect(result).toContainText('0 errors');
  await result.getByRole('button', { name: 'Save on this device' }).click();
  await result.getByRole('link', { name: 'Open' }).click();
  await expect(page.locator('.local')).toContainText('Local preview');
  await page.getByRole('button', { name: 'Remove local copy' }).click();
  await expect(page.locator('.local')).toHaveCount(0);
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now controlled by the service worker, data goes through its cache
  await expect(page.locator('[data-key="t:1:1.1"]')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Translation scripts load on demand and remain available offline after being read.
  expect(await page.evaluate(async () => (await document.fonts.load('16px "Noto Serif Devanagari"', 'फिलेमोन')).length)).toBeGreaterThan(0);
  await expect.poll(() => page.evaluate(async () => {
    const cache = await caches.open('ib-fonts');
    return (await cache.keys()).some((r) => /devanagari-devanagari.*\.woff2$/.test(r.url));
  })).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-key="t:1:1.1"]')).toContainText('கிறிஸ்து');
  expect(await page.evaluate(async () => (await document.fonts.load('16px "Noto Serif Devanagari"', 'फिलेमोन')).length)).toBeGreaterThan(0);
  await context.setOffline(false);
});

test('a Bridge (UGNT-aligned) book is readable in both source texts', async ({ page }) => {
  // 1 John: aligned against UGNT, also published remapped to the Textus Receptus (catalog default)
  // the source text is chosen in Reading settings
  await page.goto('/#/read/ta-irv/1JN/c5');
  await openSettings(page, 'Reading settings');
  const sw = page.getByTestId('source-switch');
  await expect(sw.getByRole('button', { name: 'Textus Receptus 1894' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('.edition-note')).toContainText('remapped automatically from UGNT');

  // the TR has the "three in heaven" words of 5:7; the UGNT does not (Greek word order)
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('ib-prefs') ?? '{}');
    localStorage.setItem('ib-prefs', JSON.stringify({ ...p, order: 'source' }));
  });
  await page.reload();
  const v57 = page.locator('[data-key^="s:5:7#"]');
  await expect(v57.filter({ hasText: 'οὐρανῷ' })).not.toHaveCount(0);

  await openSettings(page, 'Reading settings');
  await sw.getByRole('button', { name: 'UGNT' }).click();
  await expect(page).toHaveURL(/src=grc-ugnt/);
  await openSettings(page, 'Reading settings');
  await expect(page.getByTestId('source-switch').getByRole('button', { name: 'UGNT' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-key^="s:5:7#"]').first()).toBeVisible();
  await expect(page.locator('[data-key^="s:5:7#"]').filter({ hasText: 'οὐρανῷ' })).toHaveCount(0);
  await expect(page.locator('.edition-note')).toHaveCount(0);

  // the choice is remembered for links without ?src=
  await page.goto('/#/read/ta-irv/1JN/c1');
  await openSettings(page, 'Reading settings');
  await expect(page.getByTestId('source-switch').getByRole('button', { name: 'UGNT' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-key="s:1:1#1"]')).toContainText('ὃ');
});

test('the menu closes with its button, Escape and a tap outside', async ({ page }) => {
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  const open = page.locator('dialog[open]');
  await openMenu(page);
  await open.getByRole('button', { name: 'Close' }).click();
  await expect(open).toHaveCount(0);
  await openMenu(page);
  await page.keyboard.press('Escape');
  await expect(open).toHaveCount(0);
  await openMenu(page);
  const vp = page.viewportSize()!;
  await page.mouse.click(vp.width - 8, 8); // the backdrop: right of the drawer, above the phone sheet
  await expect(open).toHaveCount(0);
  // a settings group, opened after typing in search
  await (await openSearch(page)).fill('x');
  await page.keyboard.press('Escape');
  await openSettings(page, 'Reading settings');
  await page.keyboard.press('Escape');
  await expect(open).toHaveCount(0);
});

test('no text spills out of the page, in either view, order or language', async ({ page }) => {
  test.skip(isPhone(page), 'widths are set explicitly on desktop');
  test.setTimeout(240_000);
  const layers = { translit: true, gloss: true, strong: true, morph: true, esv: false, notes: true, footnotes: true, xrefs: true, align: true };
  const cases = [
    { width: 320, ui: 'en' }, { width: 320, ui: 'ta' }, { width: 412, ui: 'en' }, { width: 768, ui: 'ta' }, { width: 1360, ui: 'en' }
  ];
  for (const { width, ui } of cases) {
    await page.setViewportSize({ width, height: 820 });
    for (const order of ['target', 'source']) {
      await page.goto('/');
      await page.evaluate((p) => localStorage.setItem('ib-prefs', JSON.stringify(p)), { v: 2, ui, order, layers });
      for (const url of ['/#/', '/#/read/ta-irv/PHM/APPEAL', '/#/study/ta-irv/PHM/APPEAL', '/#/read/ta-irv/1JN/c1', '/#/settings']) {
        await page.goto(url);
        await page.reload();
        if (url.includes('/read/') || url.includes('/study/')) await expect(page.locator('.stack').first()).toBeVisible();
        else await page.waitForLoadState('networkidle');
        const r = await page.evaluate(() => {
          const doc = document.documentElement;
          const spill = [...document.querySelectorAll('.stack')].filter((s) => {
            const w = s.closest('.words')!.getBoundingClientRect();
            const b = s.getBoundingClientRect();
            return b.right > w.right + 1 || b.left < w.left - 1;
          }).length;
          return { scroll: doc.scrollWidth - doc.clientWidth, spill };
        });
        expect(r, `${url} at ${width}px, ${ui}, ${order} order`).toEqual({ scroll: 0, spill: 0 });
      }
    }
  }
});

test('the progress rail stays under the app bar and fills as you read', async ({ page }) => {
  await page.goto('/#/read/ta-irv/1JN/c1');
  await expect(page.locator('.stack').first()).toBeVisible();
  const nav = page.locator('.secnav.kind-rail');
  const current = nav.locator('.piece[aria-current="location"]');
  await expect(nav.locator('.row .count')).toHaveText(/^1\//);
  const fill = () => current.locator('i').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  expect(await fill()).toBeLessThan(0.5);
  // read to the end: still in view, now on a later section, and that section is filled
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(500);
  const box = (await nav.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(-1);
  expect(box.y).toBeLessThan(80);
  await expect(nav.locator('.row .count')).not.toHaveText(/^1\//);
  expect(await fill()).toBeGreaterThan(0.95);
  // the list of sections opens from the name and closes with Escape
  await nav.locator('.row').click();
  await expect(nav.locator('.list')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(nav.locator('.list')).toHaveCount(0);
  // another chapter is one tap away; chapters are named in the Bible's language
  await nav.getByRole('button', { name: /அத்தியாயம் 3/ }).click();
  await expect(page).toHaveURL(/1JN\/c3/);
  await expect(page.getByRole('heading', { level: 1, name: 'அத்தியாயம் 3' })).toBeVisible();
});

test('the section navigator style is chosen in Reading settings', async ({ page }) => {
  await page.goto('/#/read/ta-irv/1JN/c1');
  await openSettings(page, 'Reading settings');
  await page.getByRole('button', { name: 'Tabs', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.secnav.kind-tabs .tab[aria-current="location"]')).toHaveCount(1);
  await openSettings(page, 'Reading settings');
  await page.getByRole('button', { name: 'Now reading' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.secnav.kind-ring .ring')).toContainText('1:1');
  // its timeline opens in a sheet and jumps to another chapter
  await page.locator('.secnav .nowline').click();
  await page.locator('dialog[open]').getByRole('button', { name: /அத்தியாயம் 2/ }).click();
  await expect(page).toHaveURL(/1JN\/c2/);
});

test('the colour theme is chosen in App settings and remembered', async ({ page }) => {
  await page.goto('/');
  await openSettings(page, 'App settings');
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Sepia' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ib-prefs') ?? '{}').theme)).toBe('sepia');
});

test('home search opens a book or goes straight to a reference', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('searchbox').fill('Philemon');
  await page.locator('.bookhit').first().click();
  await expect(page).toHaveURL(/#\/read\/ta-irv\/PHM/);
  await page.goto('/');
  await page.getByRole('searchbox').fill('phm 1:10');
  await page.locator('.bookhit').first().click();
  await expect(page).toHaveURL(/PHM\/APPEAL/);
  await expect(page.locator('[id="v1:10"]')).toBeInViewport();
});

/** A translationCore-style aligned file for 3 John 1:1 (an unpublished book), from the bundled UGNT list. */
function uwUsfm3JN(): string {
  const lib = JSON.parse(readFileSync(join(ROOT, 'content/library/grc-ugnt/3JN.json'), 'utf8')) as { v: Record<string, [number, string, string, string, string, string][]> };
  return [
    '\\id 3JN test', '\\h 3 யோவான்', '\\c 1',
    '\\v 1 ' + lib.v['1:1'].map(([, w, , , st], k) =>
      `\\zaln-s |x-strong="${st}0" x-morph="Gr,N,,,,,NMS," x-occurrence="1" x-occurrences="1" x-content="${w}"\\*\\w சொல்${k + 1}|x-occurrence="1" x-occurrences="1"\\w*\\zaln-e\\*`
    ).join(' ')
  ].join('\n');
}

test('upload detects a new language, confirms details and remembers its preview', async ({ page }) => {
  await withoutPublishedLanguages(page, ['hi']);
  const usfm = uwUsfm3JN().replace('\\id 3JN test', '\\id 3JN IRV Hindi\n\\rem Language: hin')
    .replace(/சொல்/g, 'शब्द').replace('\\h 3 யோவான்', '\\h 3 यूहन्ना');
  await page.goto('/#/import');
  await page.locator('input[type=file]').setInputFiles({ name: '3jn.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  const form = page.getByTestId('import-details');
  await expect(form.getByLabel('Language', { exact: true })).toHaveValue('Hindi');
  await expect(form.getByRole('combobox', { name: 'Translation', exact: true })).toHaveValue('new');
  await expect(form.getByLabel('Translation name')).toHaveValue('IRV Hindi');
  await form.getByLabel('Publisher / copyright holder').fill('Example publisher');
  await form.getByLabel('Licence', { exact: true }).fill('CC BY-SA 4.0');
  await form.getByLabel('3 John (3JN) — book name').fill('तीसरा यूहन्ना');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  await page.screenshot({ path: `test-results/guided-import-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Check files' }).click();
  const primary = page.locator('.result').filter({ hasText: 'as aligned' });
  await expect(primary).toContainText('Ready');
  await primary.getByRole('button', { name: 'Save on this device' }).click();
  await primary.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page).toHaveURL(/hi-irv-hindi\/3JN/);
  await expect(page.locator('.stack').first()).toContainText('शब्द');
  await page.goto('/#/');
  await expect(page.locator('article.book').filter({ hasText: '3 John' })).toContainText('तीसरा यूहन्ना');
  await page.reload();
  await expect(page.locator('article.book').filter({ hasText: '3 John' })).toContainText('तीसरा यूहन्ना');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('shared scripts ask for a language and changed details require another check', async ({ page }) => {
  await withoutPublishedLanguages(page, ['hi']);
  const usfm = uwUsfm3JN().replace(/சொல்/g, 'शब्द').replace('\\h 3 யோவான்', '\\h 3 यूहन्ना');
  await page.goto('/#/import');
  await page.locator('input[type=file]').setInputFiles({ name: '3jn.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  const form = page.getByTestId('import-details');
  await expect(form).toContainText('These languages share a script');
  await expect(form.getByLabel('Language', { exact: true })).toHaveValue('');
  await form.getByLabel('Language', { exact: true }).fill('Hindi');
  await form.getByLabel('Publisher / copyright holder').fill('Example');
  await form.getByLabel('Licence', { exact: true }).fill('CC BY 4.0');
  await page.getByRole('button', { name: 'Check files' }).click();
  await expect(page.locator('.result').filter({ hasText: 'as aligned' })).toContainText('Ready');
  await form.getByLabel('Translation name').fill('Another Hindi Bible');
  await expect(page.locator('.result')).toHaveCount(0);
});

test('correcting a file language switches the upload destination to Malayalam', async ({ page }) => {
  await withoutPublishedLanguages(page, ['ml']);
  const usfm = uwUsfm3JN().replace('\\id 3JN test', '\\id 3JN IRV\n\\rem Language: ta').replace(/சொல்/g, 'വാക്ക്');
  await page.goto('/#/import');
  await page.locator('input[type=file]').setInputFiles({ name: '3jn.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  const form = page.getByTestId('import-details');
  const translation = form.getByRole('combobox', { name: 'Translation', exact: true });
  await expect(translation).toHaveValue('ta-irv');
  await form.getByLabel('Language', { exact: true }).fill('Malayalam');
  await expect(translation).toHaveValue('new');
  await expect(translation.locator('option[value="ta-irv"]')).toHaveCount(0);
  await expect(form).toContainText('content/translations/ml-irv-malayalam/');
  await form.getByLabel('Publisher / copyright holder').fill('Example');
  await form.getByLabel('Licence', { exact: true }).fill('CC BY 4.0');
  await page.getByRole('button', { name: 'Check files' }).click();
  await expect(page.locator('p.err')).toContainText('Confirm the language correction');
  await form.getByLabel('I confirm this language correction').check();
  await page.getByRole('button', { name: 'Check files' }).click();
  const primary = page.locator('.result').filter({ hasText: 'as aligned' });
  await expect(primary).toContainText('ml-irv-malayalam');
  await expect(primary).toContainText('Ready');
  await form.getByLabel('Language', { exact: true }).fill('Tamil');
  await expect(page.locator('.result')).toHaveCount(0);
  await expect(translation).toHaveValue('ta-irv');
});

test('mixed-language uploads are explained before building', async ({ page }) => {
  await page.goto('/#/import');
  await page.locator('input[type=file]').setInputFiles([
    { name: 'tamil.usfm', mimeType: 'text/plain', buffer: Buffer.from(uwUsfm3JN()) },
    { name: 'hindi.usfm', mimeType: 'text/plain', buffer: Buffer.from(uwUsfm3JN().replace('\\id 3JN test', '\\id 3JN Hindi')) }
  ]);
  await expect(page.getByRole('alert')).toContainText('different languages');
  await expect(page.getByRole('button', { name: 'Check files' })).toBeDisabled();
});

test('world-language search accepts Zeme Naga and preserves a short translation name', async ({ page, context }) => {
  await page.goto('/#/import');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const usfm = uwUsfm3JN().replace(/சொல்/g, 'word').replace('\\h 3 யோவான்', '\\h 3 John');
  await page.locator('input[type=file]').setInputFiles({ name: '3jn.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  await page.getByLabel('Translation name').fill('ZBP');
  await context.setOffline(true);
  await page.getByLabel('Language', { exact: true }).fill('Zeme');
  await expect(page.locator('#import-languages option')).toHaveAttribute('value', 'Zeme Naga (nzm)');
  await page.getByLabel('Language', { exact: true }).fill('Zeme Naga (nzm)');
  await expect(page.getByTestId('import-details')).toContainText('Selected: Zeme Naga (nzm)');
  // Published translations are selected automatically. This case explicitly creates another one.
  await page.getByRole('combobox', { name: 'Translation', exact: true }).selectOption('new');
  await expect(page.getByLabel('Translation name')).toHaveValue('ZBP');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Check files' }).click();
  await expect(page.locator('p.err')).toContainText('publisher / copyright holder');
  await expect(page.locator('p.err')).not.toContainText('shorter');
  await page.getByLabel('Publisher / copyright holder').fill('Example');
  await page.getByLabel('Licence', { exact: true }).fill('CC BY 4.0');
  await page.getByRole('button', { name: 'Check files' }).click();
  const primary = page.locator('.result').filter({ hasText: 'as aligned' });
  await expect(primary).toContainText('nzm-zbp');
  await expect(primary).toContainText('Ready');
});

test('several books can be saved together and duplicate books are explained', async ({ page }) => {
  await page.goto('/#/import');
  const first = { name: '3jn.usfm', mimeType: 'text/plain', buffer: Buffer.from(uwUsfm3JN()) };
  await page.locator('input[type=file]').setInputFiles([first, { ...first, name: 'duplicate.usfm', buffer: Buffer.from(uwUsfm3JN() + '\n') }]);
  await page.getByRole('button', { name: 'Check files' }).click();
  await expect(page.locator('p.err')).toContainText('More than one aligned file');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await page.locator('input[type=file]').setInputFiles([first, { name: 'PHM.usfm', mimeType: 'text/plain', buffer: readFileSync(join(ROOT, 'content/translations/ta-irv/PHM.aligned.usfm')) }]);
  await page.getByRole('button', { name: 'Check files' }).click();
  await page.getByRole('button', { name: 'Save all books on this device' }).click();
  await expect(page.locator('ul.local li')).toHaveCount(4);
  await page.goto('/#/');
  await expect(page.locator('article.book').filter({ hasText: '3 John' })).toContainText('3 யோவான்');
  await expect(page.locator('article.book').filter({ hasText: 'Philemon' })).toContainText('பிலேமோன்');
});

test('a right-to-left translation keeps its reading direction in the preview', async ({ page }) => {
  await withoutPublishedLanguages(page, ['ur']);
  await page.goto('/#/import');
  const usfm = uwUsfm3JN().replace('\\id 3JN test', '\\id 3JN Urdu\n\\rem Language: ur').replace(/சொல்/g, 'لفظ');
  await page.locator('input[type=file]').setInputFiles({ name: '3jn.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  await page.getByLabel('Publisher / copyright holder').fill('Example');
  await page.getByLabel('Licence', { exact: true }).fill('CC BY 4.0');
  await page.getByRole('button', { name: 'Check files' }).click();
  const primary = page.locator('.result').filter({ hasText: 'as aligned' });
  await primary.getByRole('button', { name: 'Save on this device' }).click();
  await primary.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page.locator('.words').first()).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.tband').first()).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.tband').first()).toHaveAttribute('lang', 'ur');
});

test('import needs only the aligned USFM, even for a book that is not published', async ({ page }) => {
  test.skip(isPhone(page), 'file picking is covered on desktop');
  const usfm = uwUsfm3JN();
  await page.goto('/#/import');
  await page.locator('input[type=file]').setInputFiles({ name: '3jn-aligned.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  await page.getByRole('button', { name: 'Check files' }).click();
  const cards = page.locator('.result.card');
  await expect(cards).toHaveCount(2, { timeout: 20000 });
  await expect(cards.filter({ hasText: 'ta-irv · UGNT' })).toContainText('as aligned');
  await expect(cards.filter({ hasText: 'ta-irv · Textus Receptus 1894' })).toContainText('remapped from UGNT');
  await expect(page.getByText('Missing files')).toHaveCount(0);
});

for (const language of [null, 'hi', 'ml']) test(`a maintainer publishes ${language ? `a new ${language} language with its first book` : 'an imported book'} as a GitHub pull request`, async ({ page }) => {
  const newLanguage = language !== null;
  const languageName = language === 'ml' ? 'Malayalam' : 'Hindi';
  if (language) await withoutPublishedLanguages(page, [language]);
  test.skip(isPhone(page), 'file picking is covered on desktop');
  // GitHub API, mocked: record what the app sends
  const sent: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  const repositoryCatalog = JSON.parse(readFileSync(join(ROOT, 'content/catalog.json'), 'utf8'));
  if (language) repositoryCatalog.translations = repositoryCatalog.translations.filter((t: { language: string }) => t.language.split('-')[0] !== language);
  const oldMap = JSON.stringify({ overrides: { '1:1#2': null } });
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const body = req.postData() ? (JSON.parse(req.postData()!) as Record<string, unknown>) : null;
    sent.push({ method: req.method(), path, body });
    const json = (status: number, data: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    if (path === '/repos/selvabenz/interlinear-bible') return json(200, { default_branch: 'main', permissions: { push: true } });
    if (path === '/user') return json(200, { login: 'maintainer' });
    if (path.endsWith('/git/ref/heads/main')) return json(200, { object: { sha: 'base' } });
    if (path.endsWith('/git/commits/base')) return json(200, { tree: { sha: 'basetree' } });
    if (path.endsWith('/contents/content/catalog.json')) return json(200, { content: Buffer.from(JSON.stringify(repositoryCatalog)).toString('base64'), encoding: 'base64' });
    if (path.includes('/contents/content/maps/')) return json(200, { content: Buffer.from(oldMap).toString('base64'), encoding: 'base64' });
    if (path.includes('/contents/')) return json(404, { message: 'Not Found' });
    if (path.endsWith('/git/blobs')) return json(201, { sha: `blob${sent.length}` });
    if (path.endsWith('/git/trees')) return json(201, { sha: 'tree1' });
    if (path.endsWith('/git/commits')) return json(201, { sha: 'commit1' });
    if (path.endsWith('/git/refs')) return json(201, {});
    if (path.endsWith('/pulls')) return json(201, { html_url: 'https://github.com/selvabenz/interlinear-bible/pull/99', number: 99 });
    return json(404, { message: 'unexpected' });
  });

  await page.goto('/#/settings');
  await page.getByTestId('publish-settings').locator('input[type=password]').fill('github_pat_test');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByTestId('publish-settings')).toContainText('OK — maintainer can write to selvabenz/interlinear-bible');

  await page.goto('/#/import');
  const usfm = newLanguage ? uwUsfm3JN().replace('\\id 3JN test', `\\id 3JN IRV ${languageName}\n\\rem Language: ${language}`).replace(/சொல்/g, language === 'ml' ? 'വാക്ക്' : 'शब्द') : uwUsfm3JN();
  await page.locator('input[type=file]').setInputFiles({ name: '3jn-aligned.usfm', mimeType: 'text/plain', buffer: Buffer.from(usfm) });
  if (newLanguage) {
    await expect(page.getByLabel('Language', { exact: true })).toHaveValue(languageName);
    await expect(page.getByRole('combobox', { name: 'Translation', exact: true })).toHaveValue('new');
    await expect(page.getByRole('combobox', { name: 'Translation', exact: true }).locator('option[value="ta-irv"]')).toHaveCount(0);
    await page.getByLabel('Publisher / copyright holder').fill('Example');
    await page.getByLabel('Licence', { exact: true }).fill('CC BY 4.0');
  }
  await page.getByRole('button', { name: 'Check files' }).click();
  await page.getByRole('button', { name: 'Publish (pull request)' }).click();
  await expect(page.getByTestId('pr-link')).toHaveAttribute('href', 'https://github.com/selvabenz/interlinear-bible/pull/99');

  const tree = sent.find((s) => s.path.endsWith('/git/trees'))!.body as { base_tree: string; tree: { path: string }[] };
  expect(tree.base_tree).toBe('basetree');
  const id = newLanguage ? `${language}-irv-${languageName.toLowerCase()}` : 'ta-irv';
  expect(tree.tree.map((t) => t.path).sort()).toEqual([
    ...(newLanguage ? ['content/catalog.json'] : []),
    'content/maps/grc-ugnt__grc-tr/3JN.json', `content/translations/${id}/3JN.aligned.usfm`
  ]);
  // the repository's hand overrides survive in the published map
  const blobs = sent.filter((s) => s.path.endsWith('/git/blobs')).map((s) => Buffer.from(String(s.body!.content), 'base64').toString('utf8'));
  expect(blobs.find((b) => b.includes('"auto"'))).toContain('"1:1#2": null');
  if (newLanguage) {
    const catalog = JSON.parse(blobs.find((b) => b.includes('"translations"'))!);
    expect(catalog.translations.slice(0, -1)).toEqual(repositoryCatalog.translations);
    expect(catalog.translations.at(-1)).toMatchObject({ id, language, name: `IRV ${languageName}`, licence: 'CC BY 4.0', attribution: 'Example' });
  }
  const pr = sent.find((s) => s.path.endsWith('/pulls'))!.body!;
  expect(pr).toMatchObject({ base: 'main', title: `content(3JN): 3 John (${id})` });
  expect(String(pr.head)).toContain(`content/${id}-3jn-`);
  expect(sent.every((s) => !s.path.includes('/contents/') || s.method === 'GET')).toBe(true);
});

test('alignment is drawn as groups: 1:1, 1:N, N:1, N:M, source-only and translation-only', async ({ page }) => {
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  const unitOf = (key: string) => page.locator(`.stack:has([data-key="${key}"])`);

  // 1:1
  await expect(unitOf('t:1:1.1')).toHaveAttribute('data-align', '1:1');
  // 1:N — one Greek word under two Tamil words, shown once
  const oneMany = unitOf('t:1:1.3');
  await expect(oneMany).toHaveAttribute('data-align', '1:N');
  await expect(oneMany.locator('.ta-w')).toHaveCount(2);
  await expect(oneMany.locator('.scol')).toHaveCount(1);
  await expect(oneMany).toHaveAttribute('data-count', '1:2');
  await expect(oneMany).toContainText('desmios');
  // N:1 — two Greek words, each with its own gloss and Strong's, under one Tamil word
  const manyOne = unitOf('t:1:1.7');
  await expect(manyOne).toHaveAttribute('data-align', 'N:1');
  await expect(manyOne.locator('.scol')).toHaveCount(2);
  await expect(manyOne.locator('.scol').nth(1)).toContainText('G0080');
  // translation word with no source word
  const added = unitOf('t:1:1.5');
  await expect(added).toHaveAttribute('data-align', '0:1');
  await expect(added).toHaveAttribute('data-count', '∅:1');
  await expect(added.locator('.ta-w')).toHaveClass(/added/); // printed in [brackets]
  await expect(added).toContainText('Required by the grammar');
  // source word with no translation word is now in the text, not only in the notes
  const untranslated = page.locator('[id="v1:2"] .stack[data-align="1:0"]');
  await expect(untranslated).toContainText('G0027');
  await expect(untranslated).toHaveAttribute('data-count', '1:∅');
  await expect(untranslated.locator('.ta-w.null')).toHaveText('–');

  // each Greek word of a group can be opened on its own
  await manyOne.locator('.scol').nth(1).click();
  await expect(page.locator('.card-read, .card-inline, .card-panel').first()).toContainText('noun — nominative singular masculine');

  // lines and notes are opt-in: nothing but the words until they are switched on in Reading settings
  await expect(page.locator('.alegend')).toHaveCount(0);
  await expect(manyOne.locator('.link')).toHaveCount(0);
  await expect(page.locator('.notes')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await openSettings(page, 'Reading settings');
  await page.getByRole('button', { name: 'Alignment lines' }).click();
  await page.getByRole('button', { name: 'Study notes' }).click();
  await expect(manyOne.locator('.link')).toHaveCount(1);
  await expect(page.locator('.notes').first()).toBeVisible();
  await page.keyboard.press('Escape');

  // source order: the same groups from the Greek side, with the added Tamil word in place
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('ib-prefs') ?? '{}');
    localStorage.setItem('ib-prefs', JSON.stringify({ ...p, order: 'source' }));
  });
  await page.reload();
  const brother = unitOf('s:1:1#7');
  await expect(brother).toHaveAttribute('data-align', 'N:1');
  await expect(brother.locator('.scol')).toHaveCount(2);
  await expect(brother.locator('.ta-w')).toHaveText('சகோதரனாகிய');
  await expect(unitOf('t:1:1.5')).toHaveAttribute('data-align', '0:1');
});

test('words from another verse carry that verse number, in both views and word orders', async ({ page }) => {
  // translation order: verse 8 renders Greek words of verse 9, which are numbered 9
  for (const view of ['read', 'study']) {
    await page.goto(`/#/${view}/ta-irv/PHM/APPEAL`);
    const mark = page.locator('#v1\\:8 .src-w .xv').first();
    await expect(mark).toHaveText('9');
    await expect(mark).toHaveAttribute('title', 'Source text of verse 9');
    // words of the verse itself are not numbered
    await expect(page.locator('#v1\\:8 .stack').first().locator('.xv')).toHaveCount(0);
  }

  // the chosen word says where its source is, and the number goes there
  await page.goto('/#/read/ta-irv/PHM/APPEAL');
  await page.locator('#v1\\:8 .stack:has(.xv) .ta-w').first().click();
  await expect(page.locator('.xref')).toContainText('Source text of verse 9');
  await page.locator('#v1\\:8 .xv').first().click();
  await expect(page.locator('#v1\\:9 .vnum')).toBeInViewport();

  // source order: the translation words are the ones from another verse
  await page.evaluate(() => localStorage.setItem('ib-prefs', JSON.stringify({ v: 2, order: 'source' })));
  await page.reload();
  const rendered = page.locator('#v1\\:8 .tband .xv').first();
  await expect(rendered).toHaveText('9');
  await expect(rendered).toHaveAttribute('title', 'Rendered in verse 9');
});

test('the import and settings pages have a way back', async ({ page }) => {
  // opened directly: back goes to the library
  await page.goto('/#/import');
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/#\/$/);
  // reached from a book: back returns to that book
  await page.goto('/#/read/ta-irv/PHM/GREETING');
  await page.waitForSelector('.stack');
  await page.evaluate(() => (location.hash = '#/import'));
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/#\/read\/ta-irv\/PHM\/GREETING/);
  await page.evaluate(() => (location.hash = '#/settings'));
  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page).toHaveURL(/#\/read\/ta-irv\/PHM\/GREETING/);
});

