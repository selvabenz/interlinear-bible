/**
 * The app's fonts. Every @font-face here carries a unicode-range, so the browser downloads a
 * file only when text in that script is on the page: a Tamil reader never fetches Telugu.
 *
 * Translation text is set in one font per script, not per language (Marathi and Nepali use the
 * Devanagari font, Assamese the Bengali one). To support another script: add its @fontsource
 * package, import its 400 and 500 weights below, add the family to --f-tr-all and a data-script
 * rule in app.css, list the script in src/lib/script.ts (and add the family to the font stack
 * in scripts/build-seo.ts).
 */

// interface, source texts, references
import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/gentium-book-plus/400.css';
import '@fontsource/gentium-book-plus/400-italic.css';
import '@fontsource/gentium-book-plus/700.css';
import '@fontsource/noto-serif-hebrew/hebrew-400.css';

// translation text, one family per script
import '@fontsource/noto-serif-tamil/400.css';
import '@fontsource/noto-serif-tamil/500.css';
import '@fontsource/noto-serif-devanagari/400.css';
import '@fontsource/noto-serif-devanagari/500.css';
import '@fontsource/noto-serif-telugu/400.css';
import '@fontsource/noto-serif-telugu/500.css';
import '@fontsource/noto-serif-kannada/400.css';
import '@fontsource/noto-serif-kannada/500.css';
import '@fontsource/noto-serif-malayalam/400.css';
import '@fontsource/noto-serif-malayalam/500.css';
import '@fontsource/noto-serif-bengali/400.css';
import '@fontsource/noto-serif-bengali/500.css';
import '@fontsource/noto-serif-gujarati/400.css';
import '@fontsource/noto-serif-gujarati/500.css';
import '@fontsource/noto-serif-gurmukhi/400.css';
import '@fontsource/noto-serif-gurmukhi/500.css';
import '@fontsource/noto-serif-oriya/400.css';
import '@fontsource/noto-serif-oriya/500.css';
