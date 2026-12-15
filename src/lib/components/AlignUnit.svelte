<script lang="ts">
  /**
   * One alignment unit of the interlinear, laid out like a printed interlinear: a column per
   * source word with the translation word(s) of its alignment group directly beneath (or above,
   * in translation order). The shape shows the kind of link: a phrase under one word (1:N), one
   * word under a rule spanning several (N:1), a dash for a source word left untranslated (1:∅),
   * [brackets] for a word the translation added (∅:1). Words that belong to another verse carry
   * that verse's number as a small superscript, the way a printed Bible numbers its verses.
   */
  import { alignCount, type AlignUnit, type Order, type SCell } from '../data/align';
  import type { Item } from '../data/model';
  import type { Layers } from '../stores/prefs.svelte';

  interface Props {
    unit: AlignUnit;
    mode: 'read' | 'study';
    order: Order;
    layers: Layers;
    sel: string | null;
    related: boolean;
    srcRtl: boolean;
    targetRtl?: boolean;
    targetLanguage?: string;
    typeTitle: string;
    contTitle: string;
    crossTitle: string;
    onselect: (key: string) => void;
    onhover: (item: Item) => void;
    oncross: (ref: string) => void;
  }
  let { unit, mode, order, layers, sel, related, srcRtl, targetRtl = false, targetLanguage, typeTitle, contTitle, crossTitle, onselect, onhover, oncross }: Props = $props();

  const selected = $derived(!!sel && (unit.tgt.some((c) => c.key === sel) || unit.src.some((c) => c.key === sel)));
  const tFirst = $derived(order === 'target');
  // the side repeated for a later part of a discontiguous group is shown muted
  const srcMuted = $derived(unit.cont && tFirst);
  const tgtMuted = $derived(unit.cont && !tFirst);
  const cls = $derived(unit.type.replace(':', '-').toLowerCase());
  // which side of the bracket fans out
  const upMany = $derived((tFirst ? unit.tgt.length : unit.src.length) > 1);
  const downMany = $derived((tFirst ? unit.src.length : unit.tgt.length) > 1);
  const stJoined = $derived(unit.src.map((c) => c.st).filter(Boolean).join(' '));
  /** one column per source word; a single empty column when there is none */
  const cols = $derived<(SCell | null)[]>(unit.src.length ? unit.src : [null]);
  type Row = 'type' | 'stTop' | 'st' | 'tr' | 'src' | 'link' | 'ta' | 'gl' | 'mo';
  /**
   * The rows of the unit, top to bottom. Source order follows the printed interlinear:
   * Strong's · transliteration · source word · translation · gloss · parsing.
   */
  const rows = $derived.by(() => {
    const r: Row[] = [];
    if (layers.align && mode === 'study') r.push('type');
    if (tFirst) {
      if (mode === 'study' && layers.strong) r.push('stTop');
      r.push('ta');
      if (layers.align) r.push('link');
      r.push('src');
      if (layers.translit) r.push('tr');
      if (layers.gloss) r.push('gl');
      if (mode === 'read' && layers.strong) r.push('st');
      if (layers.morph) r.push('mo');
    } else {
      if (layers.strong) r.push('st');
      if (layers.translit) r.push('tr');
      r.push('src');
      if (layers.align) r.push('link');
      r.push('ta');
      if (layers.gloss) r.push('gl');
      if (layers.morph) r.push('mo');
    }
    return r;
  });

  function hover() {
    const t = unit.tgt.map((c) => c.text).join(' ') || '∅';
    const s = unit.src.map((c) => c.w).join(' ') || '∅';
    onhover({
      main: tFirst ? t : s,
      second: tFirst ? s : t,
      gl: unit.src.map((c) => c.gl).filter(Boolean).join(' · ') || unit.note || '',
      st: stJoined
    });
  }
  /** the other side sits in another verse: its words carry that verse's number */
  const cross = $derived(unit.crossTo && unit.crossRef ? unit.crossTo : null);
  function jump(e: Event) {
    e.stopPropagation();
    oncross(unit.crossRef!);
  }
  function pick(e: Event, key: string) {
    e.stopPropagation();
    onselect(key);
  }
  function onkey(e: KeyboardEvent, key: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick(e, key);
    }
  }
</script>

<!--
  The unit is a grid: one column per source word, one row per layer. Layers that belong to the
  whole group (the translation words, the link rule, the type) span every column; a source
  column leaves an empty slot in those rows, so its own rows line up around them.
-->
{#snippet verseMark()}
  <button class="xv" dir="ltr" title={crossTitle} aria-label={crossTitle} onclick={jump} onkeydown={(e) => e.stopPropagation()}>{cross}</button>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<span
  class="stack {mode} a-{cls}"
  class:selected
  class:related
  class:cont={unit.cont}
  class:finding={unit.finding && layers.notes}
  class:src-first={!tFirst}
  class:typed={layers.align}
  data-align={unit.type}
  data-count={alignCount(unit)}
  dir={srcRtl ? 'rtl' : undefined}
  title={layers.align ? (unit.cont ? `${typeTitle} — ${contTitle}` : typeTitle) : undefined}
  style="grid-template-rows: repeat({rows.length}, auto); grid-template-columns: repeat({cols.length}, auto)"
  onclick={() => onselect(unit.nav.includes(sel ?? '') ? sel! : unit.nav[0])}
  onmouseenter={hover}
>
  {#each cols as c, j (c?.key ?? 'none')}
    {#if c}
      <span class="scol" class:muted={srcMuted} class:on={sel === c.key} role="button" tabindex="-1" data-key={c.key}
        style="grid-column: {j + 1}" aria-pressed={sel === c.key} onclick={(e) => pick(e, c.key)} onkeydown={(e) => onkey(e, c.key)}>
        {#each rows as kind (kind)}
          {#if kind === 'st'}<span class="row st" dir="ltr">{c.st}</span>
          {:else if kind === 'tr'}<span class="row tr" dir="ltr">{c.tr}</span>
          {:else if kind === 'src'}<span class="row src-w" dir={srcRtl ? 'rtl' : undefined}>{#if cross && tFirst && j === 0}{@render verseMark()}{/if}{c.w}</span>
          {:else if kind === 'gl'}<span class="row gl" dir="ltr">{c.gl}</span>
          {:else if kind === 'mo'}<span class="row mo" dir="ltr">{c.mo}</span>
          {:else}<span class="slot"></span>{/if}
        {/each}
      </span>
    {:else}
      <!-- a translation word with no source word: the source rows stay empty -->
      <span class="scol none" style="grid-column: 1">
        {#each rows as kind (kind)}
          {#if kind === 'st' || kind === 'tr' || kind === 'mo'}<span class="row {kind}"></span>
          {:else if kind === 'src'}<span class="row src-w" aria-label="no source word"></span>
          {:else if kind === 'gl'}<span class="row gl" dir="ltr" title={unit.note}>{unit.note ?? ''}</span>
          {:else}<span class="slot"></span>{/if}
        {/each}
      </span>
    {/if}
  {/each}
  {#each rows as kind, i (kind)}
    {#if kind === 'type'}
      <span class="row atype span" dir="ltr" style="grid-row: {i + 1}">{alignCount(unit)}{unit.cont ? ' ↩' : ''}</span>
    {:else if kind === 'stTop'}
      <span class="row st top span" dir="ltr" style="grid-row: {i + 1}">{stJoined}</span>
    {:else if kind === 'link'}
      <span class="link span" class:up={upMany} class:down={downMany} aria-hidden="true" style="grid-row: {i + 1}"></span>
    {:else if kind === 'ta'}
      <span class="tband span" class:second={!tFirst} dir={targetRtl ? 'rtl' : 'ltr'} lang={targetLanguage} style="grid-row: {i + 1}">
        {#if cross && !tFirst}{@render verseMark()}{/if}
        {#each unit.tgt as c (c.key)}
          <span class="row ta-w" class:added={!unit.src.length} class:muted={tgtMuted} class:on={sel === c.key} role="button" tabindex="-1" data-key={c.key}
            aria-pressed={sel === c.key} onclick={(e) => pick(e, c.key)} onkeydown={(e) => onkey(e, c.key)}>{c.text}</span>
        {:else}
          <span class="row ta-w null" aria-label="no translation word">–</span>
        {/each}
      </span>
    {/if}
  {/each}
</span>

<style>
  /*
   * Laid out the way a printed interlinear is: each source word is a column, and what renders
   * it sits directly beneath. How the two sides meet is shown by the shape alone —
   *   1:1  a word under a word            N:1  one word under a rule spanning several
   *   1:N  a phrase under one word        N:M  a phrase under a rule spanning several
   *   1:∅  a dash where the word would be ∅:1  the word in [brackets], no source over it
   * Rows keep one line height each so units on a line stay aligned.
   */
  .stack {
    --a: var(--muted-6); /* colour of this unit's alignment type */
    display: inline-grid;
    justify-items: start;
    align-items: start;
    column-gap: 12px;
    min-width: 0;
    max-width: 100%;
    text-align: start;
    margin-block: 0 var(--unit-row-gap, 20px);
    margin-inline: 0 var(--unit-col-gap, 8px);
    padding: 3px 7px 4px;
    border-radius: 8px;
    cursor: pointer;
    background: transparent;
    transition: background 0.16s ease, opacity 0.16s ease;
    -webkit-tap-highlight-color: transparent;
  }
  .a-1-n,
  .a-n-1,
  .a-n-m {
    --a: var(--accent);
  }
  .a-1-0 {
    --a: var(--gold);
  }
  .a-0-1 {
    --a: var(--muted-4);
  }
  @media (hover: hover) {
    .stack:hover {
      background: var(--hover);
    }
  }
  .stack.related {
    background: var(--related);
  }
  .stack.selected {
    background: var(--select);
  }
  .span {
    grid-column: 1 / -1;
    min-width: 0;
    max-width: 100%;
  }
  .scol {
    grid-row: 1 / -1;
    display: grid;
    grid-template-rows: subgrid;
    justify-items: start;
    min-width: 0;
    max-width: 100%;
    border-radius: 5px;
    outline: none;
  }
  .slot {
    display: block;
  }
  .tband {
    position: relative; /* above the source columns, which pass behind this row */
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    column-gap: 0.4em;
  }
  .stack[dir='rtl'].src-first .tband {
    justify-self: stretch;
    justify-content: flex-end;
  }
  .scol:focus-visible,
  .ta-w:focus-visible {
    box-shadow: 0 0 0 2px var(--accent);
  }
  .row {
    display: block;
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .row:empty::before {
    content: '\00a0';
  }

  /* alignment type (study view) and the rule that ties a group together */
  .atype {
    font-family: var(--f-mono);
    font-size: 9.5px;
    min-height: 13px;
    line-height: 13px;
    letter-spacing: 0.04em;
    color: var(--a);
  }
  .a-1-1 .atype {
    color: var(--muted-7);
  }
  .link {
    display: block;
    justify-self: stretch;
    box-sizing: border-box;
    height: 5px;
    margin: 1px 0 2px;
    border: 0 solid var(--a);
    opacity: 0.7;
    pointer-events: none; /* a click on the rule goes to the source word behind it */
  }
  /* several words above: a bracket opening upwards; several below: opening downwards */
  .link.up {
    border-width: 0 1px 1px;
    border-radius: 0 0 4px 4px;
  }
  .link.down {
    border-width: 1px 1px 0;
    border-radius: 4px 4px 0 0;
  }
  .link.up.down {
    border-width: 1px;
    border-radius: 3px;
  }
  .cont .link {
    border-style: dashed;
  }

  /* translation word */
  .ta-w {
    font-family: var(--f-tr);
    font-size: var(--ta-size);
    min-height: calc(var(--ta-size) * 1.65);
    line-height: calc(var(--ta-size) * 1.65);
    color: var(--tgt-word);
    border-radius: 5px;
    outline: none;
  }
  .study .ta-w {
    font-weight: 500;
    font-size: calc(var(--ta-size) + 1px);
  }
  .finding .ta-w:not(.null) {
    text-decoration: underline dotted var(--mark);
    text-decoration-thickness: 1.5px;
    text-underline-offset: 4px;
  }
  /* the chosen word is underlined in its own colour, so the two languages stay distinct */
  .ta-w.on,
  .scol.on .src-w {
    text-decoration: underline;
    text-decoration-thickness: 2px;
    text-underline-offset: 5px;
  }
  /* a word the translation added: [bracketed], as interlinears print it */
  .ta-w.added {
    color: var(--muted-2);
  }
  .ta-w.added::before {
    content: '[';
    color: var(--muted-5);
  }
  .ta-w.added::after {
    content: ']';
    color: var(--muted-5);
  }

  /* source word */
  .src-w {
    font-family: var(--f-gr);
    font-size: var(--src-size);
    min-height: calc(var(--src-size) * 1.45);
    line-height: calc(var(--src-size) * 1.45);
    color: var(--src-word);
  }
  .src-w[dir='rtl'] {
    font-family: var(--f-he);
    font-size: calc(var(--src-size) + 3px);
    line-height: calc((var(--src-size) + 3px) * 1.5);
    min-height: calc((var(--src-size) + 3px) * 1.5);
  }
  /* source order: the source word is the line being read, so it is the large one */
  .src-first .src-w {
    font-size: calc(var(--src-size) + 5px);
    min-height: calc((var(--src-size) + 5px) * 1.5);
    line-height: calc((var(--src-size) + 5px) * 1.5);
  }
  .src-first .src-w[dir='rtl'] {
    font-size: calc(var(--src-size) + 9px);
    min-height: calc((var(--src-size) + 9px) * 1.5);
    line-height: calc((var(--src-size) + 9px) * 1.5);
  }
  .tband.second .ta-w {
    font-weight: 400;
  }
  .muted,
  .scol.muted .row {
    color: var(--muted-6) !important;
    font-weight: 400 !important;
  }
  .null {
    color: var(--muted-5) !important;
    font-family: var(--f-ui) !important;
    font-weight: 400 !important;
    cursor: default;
  }

  .tr {
    font-family: var(--f-gr);
    font-style: italic;
    font-size: 12.5px;
    min-height: 17px;
    line-height: 17px;
    color: var(--muted);
  }
  .gl {
    font-size: 12px;
    min-height: 16px;
    line-height: 16px;
    color: var(--gloss);
  }
  /* the reason a word was added keeps its row but is not printed: it is in the tooltip and the word's detail */
  .none .gl {
    width: 0;
    min-width: 100%;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: clip;
    opacity: 0; /* the brackets already say it was added; the reason is the tooltip */
  }
  .study .gl {
    color: var(--ink-2);
    font-size: 12.5px;
    min-height: 17px;
    line-height: 17px;
  }
  .st {
    font-family: var(--f-mono);
    font-size: 10px;
    min-height: 14px;
    line-height: 14px;
    color: var(--accent-ink);
  }
  .mo {
    font-family: var(--f-mono);
    font-size: 10px;
    min-height: 14px;
    line-height: 14px;
    color: var(--muted-2);
  }
  /*
   * Words from another verse: that verse's number, set like a verse number in running text.
   * It takes no row of its own, so every unit on a line keeps the same height.
   */
  .xv {
    position: relative;
    top: -0.75em;
    margin: 0;
    margin-inline-end: 2px;
    padding: 0 1px;
    border: none;
    border-radius: 3px;
    background: none;
    color: var(--gold);
    font-family: var(--f-mono);
    font-size: 9.5px;
    font-weight: 500;
    line-height: 1;
    letter-spacing: 0;
    cursor: pointer;
  }
  .tband .xv {
    top: 0;
    align-self: flex-start;
    margin-top: calc(var(--ta-size) * 0.2);
    margin-inline-end: -0.28em;
  }
  .cont .xv {
    color: var(--muted-5);
  }
  .xv:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  @media (hover: hover) {
    .xv:hover {
      color: var(--accent-ink);
      text-decoration: underline;
    }
  }
  @media (max-width: 600px) {
    .stack {
      column-gap: 8px;
      padding-inline: 4px;
    }
  }
</style>
