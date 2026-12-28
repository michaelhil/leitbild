<script lang="ts">
  import type { Client } from '@leitbild/view'
  import { timeInWords } from '../visuals.ts'
  import Drawing from './Drawing.svelte'
  import { ranOf } from './messages.ts'
  import { type Address, type OneDisplay, openDisplay } from './one-display.ts'
  import { type Drawn, nothingBefore, readingsOf, rowsOf, shownBy } from './readings.ts'
  import Values from './Values.svelte'

  /** One display, as large as its frame, and nothing around it. */
  const { client, address }: { readonly client: Client; readonly address: Address } = $props()
  let now = $state.raw<OneDisplay>()
  const before = nothingBefore()
  $effect(() => { const { close } = openDisplay(client, address, said => { now = said }); return close })
  const its = $derived(now === undefined || 'why' in now ? undefined : now)
  const drawn = $derived(its?.definition.properties?.drawing?.is as unknown as Drawn | undefined), rows = $derived(rowsOf(its?.definition.properties?.values?.is))
  const readings = $derived(its === undefined ? [] : readingsOf(drawn, rows, shownBy(its.held), its.all, its.time, before))
  const ran = $derived((void readings, drawn === undefined || its === undefined ? undefined : ranOf(drawn, before, its.time)))
</script>

<main aria-label={its === undefined ? undefined : String(its.held.parameters?.label ?? its.held.name)}>
  {#if now !== undefined && 'why' in now}<p role="alert">{now.why}</p>
  {:else if its !== undefined}
    {#if its.old}<p role="status">Old: this is what was so at {timeInWords(its.time, undefined)}. Nothing newer is told.</p>{/if}
    <div class:old={its.old} class:both={drawn !== undefined && rows.length > 0}>
      {#if rows.length > 0}<Values {rows} {readings} ran={before.ran} time={its.time} />{/if}
      {#if drawn !== undefined && ran !== undefined}<Drawing {drawn} {readings} {ran} fills />{/if}
      {#if drawn === undefined && rows.length === 0}<p>This display shows nothing.</p>{/if}
    </div>
  {/if}
</main>

<style>
  main { position: fixed; inset: 0; display: flex; flex-direction: column; background: var(--container-background-color); color: var(--element-active-color); font: 14px/1.4 var(--font-family-main); }
  main > div { flex: 1; min-height: 0; overflow: auto; } p { margin: 0; padding: 8px 12px; }
  .both { display: grid; grid-template: minmax(0, 1fr) / minmax(200px, auto) minmax(0, 1fr); gap: 16px; } .old { opacity: 0.45; }
  @media (max-width: 700px) { .both { grid-template: auto minmax(240px, 1fr) / minmax(0, 1fr); } }
</style>
