<script lang="ts">
  /**
   * One alignment unit of the interlinear: the translation word(s) of an alignment group and
   * the source word(s) they render, drawn as one block. A bracket between the two bands shows
   * the shape of the link (1:1, 1:N, N:1, N:M); a word with nothing on the other side stands
   * over (or under) ∅. Counts are written source:target.
   */
  import { alignCount, type AlignUnit, type Order } from '../data/align';
  import type { Item } from '../data/model';
  import type { Layers } from '../stores/prefs.svelte';

  interface Props {
    unit: AlignUnit;
    mode: 'read' | 'study';
    order: Order;
    layers: Layers;
    sel: string | null;
    related: boolean;
    dim: boolean;
    srcRtl: boolean;
    typeTitle: string;
    contTitle: string;
    crossTitle: string;
    onselect: (key: string) => void;
    onhover: (item: Item) => void;
    oncross: (ref: string) => void;
  }
  let { unit, mode, order, layers, sel, related, dim, srcRtl, typeTitle, contTitle, crossTitle, onselect, onhover, oncross }: Props = $props();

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

{#snippet tband()}
  <span class="band tband" class:second={!tFirst} dir={srcRtl ? 'ltr' : undefined}>
    {#each unit.tgt as c (c.key)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="row ta-w" class:muted={tgtMuted} class:on={sel === c.key} role="button" tabindex="-1" data-key={c.key}
        aria-pressed={sel === c.key} onclick={(e) => pick(e, c.key)} onkeydown={(e) => onkey(e, c.key)}>{c.text}</span>
    {:else}
      <span class="row ta-w null" aria-label="no translation word">∅</span>
    {/each}
  </span>
{/snippet}

{#snippet sband()}
  <span class="band sband" class:main={!tFirst} dir={srcRtl ? 'rtl' : undefined}>
    {#each unit.src as c (c.key)}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <span class="scol" class:muted={srcMuted} class:on={sel === c.key} role="button" tabindex="-1" data-key={c.key}
        aria-pressed={sel === c.key} onclick={(e) => pick(e, c.key)} onkeydown={(e) => onkey(e, c.key)}>
        {#if mode === 'study' && layers.strong && !tFirst}<span class="row st" dir="ltr">{c.st}</span>{/if}
        <span class="row src-w" dir={srcRtl ? 'rtl' : undefined}>{c.w}</span>
        {#if layers.translit}<span class="row tr" dir="ltr">{c.tr}</span>{/if}
        {#if layers.gloss}<span class="row gl" dir="ltr">{c.gl}</span>{/if}
        {#if mode === 'read' && layers.strong}<span class="row st" dir="ltr">{c.st}</span>{/if}
        {#if layers.morph}<span class="row mo" dir="ltr">{c.mo}</span>{/if}
      </span>
    {:else}
      <span class="scol none">
        {#if mode === 'study' && layers.strong && !tFirst}<span class="row st"></span>{/if}
        <span class="row src-w null" aria-label="no source word">∅</span>
        {#if layers.translit}<span class="row tr"></span>{/if}
        {#if layers.gloss}<span class="row gl" dir="ltr">{unit.note ?? ''}</span>{/if}
        {#if mode === 'read' && layers.strong}<span class="row st"></span>{/if}
        {#if layers.morph}<span class="row mo"></span>{/if}
      </span>
    {/each}
  </span>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<span
  class="stack {mode} a-{cls}"
  class:selected
  class:related
  class:dim
  class:cont={unit.cont}
  class:finding={unit.finding && layers.notes}
  class:src-first={!tFirst}
  class:typed={layers.align}
  data-align={unit.type}
  onclick={() => onselect(unit.nav.includes(sel ?? '') ? sel! : unit.nav[0])}
  onmouseenter={hover}
>
  {#if layers.align}
    <span class="row atype" dir="ltr" title={unit.cont ? `${typeTitle} — ${contTitle}` : typeTitle}>{alignCount(unit)}{unit.cont ? ' ↩' : ''}</span>
  {/if}
  {#if mode === 'study' && layers.strong && tFirst}<span class="row st top" dir="ltr">{stJoined}</span>{/if}
  {#if tFirst}{@render tband()}{:else}{@render sband()}{/if}
  {#if layers.align}<span class="link" class:up={upMany} class:down={downMany} aria-hidden="true"></span>{/if}
  {#if tFirst}{@render sband()}{:else}{@render tband()}{/if}
  {#if unit.crossTo && unit.crossRef}
    <button
      class="cross"
      title={crossTitle}
      onclick={(e) => {
        e.stopPropagation();
        oncross(unit.crossRef!);
      }}>↗ {unit.crossTo}</button
    >
  {/if}
</span>

<style>
  /*
   * A unit is a column: [type] · first band · bracket · second band. Rows keep one line
   * height each so units on a line stay aligned; a band only wraps when the unit alone is wider
   * than the whole line, so nothing ever spills out of the text column.
   */
  .stack {
    --a: var(--muted-6); /* colour of this unit's alignment type */
    display: inline-flex;
    flex-direction: column;
    align-items: stretch;
    min-width: 0;
    max-width: 100%;
    text-align: start;
    margin: 0 3px 6px 0;
    padding: 3px 6px 4px;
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
  /* groups of several words read as one block even when nothing is selected */
  .typed.a-1-n,
  .typed.a-n-1,
  .typed.a-n-m {
    background: var(--accent-wash);
  }
  .typed.a-1-0 {
    background: var(--gold-soft);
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
  .stack.dim {
    opacity: 0.28;
  }
  .band {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    column-gap: 9px;
    min-width: 0;
    max-width: 100%;
  }
  .scol {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    max-width: 100%;
    border-radius: 5px;
    outline: none;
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

  /* alignment type and bracket */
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
    box-sizing: border-box;
    height: 5px;
    margin: 1px 0 2px;
    border: 0 solid var(--a);
  }
  /* several words above: a bracket opening upwards; several below: opening downwards */
  .link.up {
    border-width: 0 1.5px 1.5px;
    border-radius: 0 0 4px 4px;
  }
  .link.down {
    border-width: 1.5px 1.5px 0;
    border-radius: 4px 4px 0 0;
  }
  .link.up.down {
    border-width: 1.5px;
    border-radius: 3px;
  }
  .cont .link {
    border-style: dashed;
  }

  /* translation word */
  .ta-w {
    font-family: var(--f-ta);
    font-size: var(--ta-size);
    min-height: calc(var(--ta-size) * 1.65);
    line-height: calc(var(--ta-size) * 1.65);
    color: var(--ink);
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
  .ta-w.on,
  .scol.on .src-w {
    color: var(--gold);
  }

  /* source word */
  .src-w {
    font-family: var(--f-gr);
    font-size: var(--src-size);
    min-height: calc(var(--src-size) * 1.45);
    line-height: calc(var(--src-size) * 1.45);
    color: var(--greek);
  }
  .study .src-w {
    color: var(--accent-ink);
  }
  .src-w[dir='rtl'] {
    font-family: var(--f-he);
    font-size: calc(var(--src-size) + 3px);
    line-height: calc((var(--src-size) + 3px) * 1.5);
    min-height: calc((var(--src-size) + 3px) * 1.5);
    align-self: stretch;
    text-align: right;
  }
  .sband.main .src-w {
    font-size: calc(var(--src-size) + 2px);
    min-height: calc((var(--src-size) + 2px) * 1.5);
    line-height: calc((var(--src-size) + 2px) * 1.5);
    color: var(--ink);
  }
  .sband.main .src-w[dir='rtl'] {
    font-size: calc(var(--src-size) + 5px);
    min-height: calc((var(--src-size) + 5px) * 1.5);
    line-height: calc((var(--src-size) + 5px) * 1.5);
  }
  .sband.main .scol.on .src-w {
    color: var(--gold);
  }
  .tband.second .ta-w {
    font-weight: 400;
    color: var(--ink-3);
    font-size: calc(var(--ta-size) - 1px);
  }
  .tband.second .ta-w.on {
    color: var(--gold);
  }
  .muted,
  .scol.muted .row {
    color: var(--muted-6) !important;
    font-weight: 400 !important;
  }
  .null {
    color: var(--a) !important;
    font-family: var(--f-ui) !important;
    font-weight: 400 !important;
    cursor: default;
  }

  .tr {
    font-family: var(--f-gr);
    font-style: italic;
    font-size: 12px;
    min-height: 16px;
    line-height: 16px;
    color: var(--muted);
  }
  .gl {
    font-size: 12px;
    min-height: 16px;
    line-height: 16px;
    color: var(--gloss);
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
  .cross {
    align-self: flex-start;
    margin-top: 2px;
    padding: 1px 6px;
    border: none;
    border-radius: 999px;
    background: var(--mark-soft);
    color: var(--mark);
    font-size: 10px;
    font-family: var(--f-mono);
  }
  .read .cross {
    background: var(--gold-soft);
    color: var(--gold);
  }
</style>
