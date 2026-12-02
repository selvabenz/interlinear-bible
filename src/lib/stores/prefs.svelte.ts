import type { UiLang } from '../i18n/labels';
import type { Order } from '../data/align';

export interface Layers {
  translit: boolean;
  gloss: boolean;
  strong: boolean;
  morph: boolean;
  esv: boolean;
  /** study notes under a verse (untranslated source words, study marks, added words) */
  notes: boolean;
  /** the translation's footnotes under a verse */
  footnotes: boolean;
  /** the translation's cross-references under a verse */
  xrefs: boolean;
  /** the thin rule tying an alignment group together (and its 1:2 count in Study view) */
  align: boolean;
}

export type Theme = 'system' | 'light' | 'dark' | 'sepia';
/** the section navigator under the app bar: progress rail (default), tabs, or "now reading" */
export type NavStyle = 'rail' | 'tabs' | 'ring';
export const NAV_STYLES: NavStyle[] = ['rail', 'tabs', 'ring'];
export const THEMES: Theme[] = ['system', 'light', 'dark', 'sepia'];

export interface Prefs {
  /** settings version; raised when a default changes and saved values must follow it once */
  v: number;
  ui: UiLang;
  /** colour theme; 'system' follows the device's light/dark setting */
  theme: Theme;
  navStyle: NavStyle;
  layers: Layers;
  order: Order;
  taSize: number;     // translation word size, px (design: 14–22, default 16)
  srcSize: number;    // source word size, px (design: 12–20, default 15.5)
  esvKey: string;
  railOpen: boolean;
  showAllBooks: boolean;
  translation: string;
  /** preferred source text per testament (e.g. { NT: 'grc-ugnt' }); unset = the catalog default */
  sources: { NT?: string; OT?: string };
  /** maintainers: GitHub repository and fine-grained token used to publish imported books */
  githubRepo: string;
  githubToken: string;
}

const KEY = 'ib-prefs';
const VERSION = 2;
const DEFAULTS: Prefs = {
  v: VERSION,
  ui: 'en',
  theme: 'system',
  navStyle: 'rail',
  layers: { translit: true, gloss: true, strong: true, morph: true, esv: false, notes: false, footnotes: false, xrefs: false, align: false },
  order: 'target',
  taSize: 16,
  srcSize: 15.5,
  esvKey: '',
  railOpen: false,
  showAllBooks: false,
  translation: '',
  sources: {},
  githubRepo: 'selvabenz/interlinear-bible',
  githubToken: ''
};

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      const layers = { ...DEFAULTS.layers, ...(p.layers ?? {}) };
      // v2: lines, notes, footnotes and cross-references became opt-in — applied once to saved settings
      if ((p.v ?? 1) < 2) Object.assign(layers, { notes: false, footnotes: false, xrefs: false, align: false });
      return { ...DEFAULTS, ...p, v: VERSION, layers, sources: { ...(p.sources ?? {}) } };
    }
  } catch {
    /* private mode or corrupt value: use defaults */
  }
  return structuredClone(DEFAULTS);
}

export const prefs = $state<Prefs>(load());

export function savePrefs(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* storage unavailable */
  }
}

/** The palette actually shown: 'system' resolved against the device setting. */
export function resolvedTheme(t: Theme): Exclude<Theme, 'system'> {
  if (t !== 'system') return t;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function resetPrefs(): void {
  const { esvKey, githubRepo, githubToken } = prefs;
  Object.assign(prefs, structuredClone(DEFAULTS), { esvKey, githubRepo, githubToken });
}
