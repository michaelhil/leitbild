<script lang="ts">
  import { alertCensus, alertTiles, filtered, type AlertFilter, type DeclaredCategory } from '../../../features/displays/alerts/census.ts'
  import { fitLines, listLines, type ListLine } from '../../../features/displays/alerts/list.ts'
  import { unacknowledged, type AlertRow } from '../../../features/displays/alerts/rows.ts'
  import type { VignetteSection } from '../../../features/displays/compose/model.ts'
  import { runOnMount } from '../../svelte-lifecycle.svelte.ts'
  import AlertCounts from './AlertCounts.svelte'
  import { elementOf, fitRow, inSection, rowParts, UNACK_WORD, type RowParts } from './alerts.ts'
  import AlertRowLine from './AlertRowLine.svelte'
  import AlertsView from './AlertsView.svelte'
  import AlertTiles from './AlertTiles.svelte'
  import { VIGNETTE_ROW_PX } from '../../../drawing/grid.ts'
  import { rowMeasure } from './row-measure.ts'
  import { acknowledging } from './acknowledging.svelte.ts'
  import { drawsElement, markElements, onDrawingsChange, requestElement } from './selection.ts'
  import { tileLayout, tilesHeight, tileStrip } from './tile-fit.ts'
  import { vignetteOpening } from './opening.svelte.ts'
  import { alertRowTarget } from './row-target.ts'

  // A vignette's alerts (plan v5 W2.1, W2.2, W2.5, W2.7): its objects' alert rows
  // (or the whole scene's), or only those on its elements or observables, in
  // list order (features/displays/alerts/list.ts): first-outs ("1st RX TRIP:
  // …"), what challenges an object's own states, new alarms by priority,
  // returned ones, then "15 expected after RX TRIP ▸" and "2 standing ▸",
  // each opening in place. About whole objects, it heads with its counts
  // (AlertCounts) and, where they leave room for three rows, its tiles
  // (AlertTiles; else, where one row of them does, its worst tiles in one
  // compact row): each narrows the list (never to no rows), a tile also
  // pointing its alerts' items out on the drawing (selection.ts). It fills the
  // room its frame gives it, a row to a line, each row's parts fitted to its
  // width (fitRow); what does not fit is counted on "+N more", which opens the
  // full alerts view (L4) after this display, and the closing aggregates keep
  // their lines. A row on an element opens it: its drawing here selects it,
  // else its default opens after this display (opening.svelte.ts); a row on a
  // group, an observable, or in a list of several objects its object, opens
  // that (row-target.ts). In the display window a person acknowledges what an
  // aggregate folds ("ACK 15") and, in an element's own alerts (its
  // faceplate), each row. The full view itself is AlertsView.
  let { rows, categories, section, room, frame = false }: {
    rows: ReadonlyArray<AlertRow>
    /** By object: the categories its plugin declares (the sample's), its tiles. */
    categories?: Readonly<Record<string, ReadonlyArray<DeclaredCategory>>> | undefined
    /** Its objects (or the whole scene), and the elements or observables it narrows to; `all`: the full alerts view. */
    section: Pick<Extract<VignetteSection, { kind: 'alerts' }>, 'objectIds' | 'elements' | 'refs' | 'all'>
    /** The section's rows: one for its head, the rest for lines, until it has measured its room. */
    room: number
    /** A dashboard's run frame (R4 B4): its tiles stand while they leave the list a line ("+N more"), not five. */
    frame?: boolean
  } = $props()

  /** The fewest lines the tiles leave the list: three rows, "+N more" and an aggregate (§5.5: counts and three rows on screen). */
  const LINES_BESIDE_TILES = 5
  /** The fewest lines one compact row of tiles leaves the list: three rows and "+N more". */
  const LINES_BESIDE_STRIP = 4

  const opening = vignetteOpening()
  /** Counts the display's drawings starting or stopping to listen (selection.ts): a row on its own element asks again. */
  let drawings = $state(0)
  runOnMount(() => {
    // Once mounted (a drawing mounted before this list is listening by now), and whenever one starts or stops.
    drawings += 1
    return onDrawingsChange(() => { drawings += 1 })
  })
  let root: HTMLElement | undefined = $state()
  let head: HTMLElement | undefined = $state()
  let list: HTMLElement | undefined = $state()
  /** The section's width and height, its head's, and the height its lines have: what its head and tiles leave them. */
  let size = $state<{ width: number; height: number; head: number; lines: number; rows: number } | null>(null)
  let open = $state<ReadonlySet<string>>(new Set())
  let chosen = $state<AlertFilter | null>(null)
  let failure = $state<string | null>(null)
  runOnMount(() => {
    if (root === undefined || list === undefined) return
    const observer = new ResizeObserver(() => {
      if (root !== undefined && list !== undefined) size = { width: root.clientWidth, height: root.clientHeight, head: head?.offsetHeight ?? 0, lines: list.clientHeight, rows: list.clientWidth }
    })
    for (const node of [root, list, head]) if (node !== undefined) observer.observe(node)
    return () => { observer.disconnect(); markElements(null) }
  })

  const own = $derived(rows.filter(inSection(section)))
  const several = $derived(new Set(own.map(row => row.objectId)).size > 1)
  /** About whole objects: it counts and tiles them; an element's or a value's own alerts are a few rows. */
  const whole = $derived(section.elements === undefined && section.refs === undefined)
  /** The page of one reading counts that reading's own alerts: beside an alarm that stands on its equipment, "none" alone would deny it. */
  const noneHere = $derived(section.refs === undefined ? 'none' : 'none on this reading')
  const objects = $derived(section.objectIds === 'scene' ? [...new Set(own.map(row => row.objectId))] : section.objectIds)
  const census = $derived(alertCensus(own))
  const tiles = $derived(whole ? alertTiles(own, objects.length === 1 ? categories?.[objects[0]!] : undefined) : [])
  /** What it is narrowed to, while that keeps a row. */
  const filter = $derived(chosen !== null && filtered(own, chosen, tiles).length > 0 ? chosen : null)
  const listed = $derived(filter === null ? own : filtered(own, filter, tiles))
  const nowMs = $derived(opening?.now ?? Number.NaN)
  const measure = rowMeasure()
  /** A person acknowledges here: in the display window (D-B1, Q19), each row of an element's own alerts, and what an aggregate folds. */
  const acks = $derived(opening?.acknowledges === true)
  /** What of a row stands on its one line in the section's width. */
  const fitted = (row: AlertRow): RowParts => {
    const parts = rowParts(row, nowMs, several ? row.objectLabel : undefined, acks && !whole && row.acknowledge !== undefined)
    return size === null ? parts : fitRow(parts, size.rows, measure)
  }
  const { acking, ack } = acknowledging(() => opening, reason => { failure = reason })
  const layout = $derived(size === null ? null : tileLayout(tiles, size.width, measure))
  // Narrowed, every aggregate stands open: the rows it was narrowed to are what it shows.
  const lines = $derived(listLines(listed, filter === null ? open : 'all'))
  /** Tiles stand where they leave the list its fewest lines: in a dashboard's run frame, one. */
  const tiled = $derived(tiles.length > 0 && size !== null && layout !== null
    && size.height - size.head - tilesHeight(tiles, layout.columns) - 4 >= Math.min(listLines(own, open).length, frame ? 1 : LINES_BESIDE_TILES) * VIGNETTE_ROW_PX)
  /** Else one compact row of the worst tiles, where it leaves the list three rows and "+N more" (a narrow display's band). */
  const strip = $derived(size === null || tiled ? null : tileStrip(tiles, size.width, measure))
  const stripped = $derived(strip !== null && strip.shown.length > 0 && size !== null
    && size.height - size.head - VIGNETTE_ROW_PX >= Math.min(listLines(own, open).length, LINES_BESIDE_STRIP) * VIGNETTE_ROW_PX)
  /** Grid rows for lines: what its list measures, else its composed rows less its head. */
  const budget = $derived(Math.max(1, size === null ? room - 1 - (failure === null ? 0 : 1) : Math.floor(size.lines / VIGNETTE_ROW_PX)))
  // Where its counts head it, they say what its aggregates fold, which then give way before its third row.
  // Short of room, the first-outs its vignette's trip line shows give their rows to new alarms.
  const fit = $derived(fitLines(lines, budget, whole, opening?.carried))
  const hiddenUnack = $derived(fit.hidden.filter(unacknowledged).length)
  const title = $derived(section.objectIds === 'scene' || several ? 'Alerts in the scene' : `Alerts · ${own[0]?.objectLabel ?? ''}`)

  const narrow = (next: AlertFilter | null): void => {
    chosen = next
    const tile = next?.kind === 'tile' ? tiles.find(entry => entry.key === next.key) : undefined
    markElements(tile === undefined ? null : { objectId: tile.rows[0]!.objectId, elementIds: tile.rows.flatMap(row => elementOf(row) ?? []) })
  }
  const toggle = (key: string): void => { open = open.has(key) ? new Set([...open].filter(entry => entry !== key)) : new Set([...open, key]) }
  /** What a row opens (row-target.ts): its element, group or observable, or in a list of several objects its object. */
  const press = (row: AlertRow): (() => void) | undefined => {
    const target = alertRowTarget(row, section.objectIds === 'scene' || section.objectIds.length > 1, section.elements)
    // On the display's own element: selected in place where drawn (its outline, its faceplate), never opened again;
    // asked again as the display's drawings mount (`drawings`).
    if (target?.kind === 'in-place') return drawings >= 0 && drawsElement(target.objectId, target.elementId) ? () => { requestElement({ objectId: target.objectId, elementId: target.elementId, how: 'select' }) } : undefined
    if (opening === undefined || target === null || opening.where === null) return undefined
    const opened = (): Promise<string | null> => target.kind === 'element' ? opening.element(target.objectId, target.elementId) : opening.subject(target.subject)
    return () => { void opened().then(reason => { failure = reason === null ? null : `${row.alert.message} cannot be opened: ${reason}` }) }
  }
  const more = (): void => { opening?.alerts(section.objectIds, title.replace(/ · $/, '')) }
</script>

{#snippet line(entry: ListLine)}
  {#if entry.kind === 'row'}
    <li><AlertRowLine row={entry.row} parts={fitted(entry.row)} {nowMs} faded={entry.part === 'expected'} onopen={press(entry.row)} onack={ack([entry.row])} acking={acking(entry.row)} /></li>
  {:else}
    {@const asking = entry.rows.filter(unacknowledged).length}
    {@const ackable = acks ? entry.rows.filter(row => row.acknowledge !== undefined) : []}
    <li class="folds"><button type="button" class="aggregate" class:expected={entry.part === 'expected'} aria-expanded={entry.open} onclick={() => toggle(entry.key)}>
      <span class="label">{entry.label}</span>{#if asking > 0}<span class="unack">{asking} {UNACK_WORD}</span>{/if}<span class="caret" aria-hidden="true">{entry.open ? '▾' : '▸'}</span>
    </button>{#if ackable.length > 0}<button type="button" class="ack" disabled={ackable.every(acking)} title={`Acknowledge the ${ackable.length} ${entry.label}`} onclick={ack(ackable)}>ACK {ackable.length}</button>{/if}</li>
  {/if}
{/snippet}

{#if section.all === true}
  <AlertsView rows={own} {categories} {nowMs} {several} {press} />
{:else}
  <section class="alerts" class:frame aria-label="Alerts" bind:this={root}>
    <div class="head" bind:this={head}>
      {#if whole}
        <h2>{section.objectIds === 'scene' ? 'Alerts in the scene' : 'Alerts'} · {own.length === 0 ? 'none' : own.length}</h2>
        <AlertCounts {census} {filter} onfilter={narrow} />
      {:else}
        <h2>Alerts · {own.length === 0 ? noneHere : own.length}{#if census.unacknowledged > 0}{' · '}<span class="unack">{census.unacknowledged} {UNACK_WORD}</span>{/if}</h2>
      {/if}
    </div>
    {#if tiled && layout !== null}<div class="tiles"><AlertTiles {tiles} {layout} {filter} onfilter={narrow} /></div>
    {:else if stripped && strip !== null}<div class="tiles strip"><AlertTiles {tiles} {strip} {filter} onfilter={narrow} /></div>{/if}
    {#if failure !== null}<p class="failure" role="status">{failure}</p>{/if}
    <ul bind:this={list}>
      {#each fit.shown as entry (entry.kind === 'row' ? `${entry.part}|${entry.row.key}` : entry.key)}{@render line(entry)}{/each}
      {#if fit.hidden.length > 0}
        <li>
          {#if opening !== undefined && opening.where !== null}
            <button type="button" class="more" title="Open every alert, by category" onclick={more}>+{fit.hidden.length} more{#if hiddenUnack > 0}{' · '}{hiddenUnack} {UNACK_WORD}{/if} ›</button>
          {:else}
            <p class="more">+{fit.hidden.length} more{#if hiddenUnack > 0}{' · '}{hiddenUnack} {UNACK_WORD}{/if}</p>
          {/if}
        </li>
      {/if}
      {#each fit.pinned as entry (entry.kind === 'row' ? entry.row.key : entry.key)}{@render line(entry)}{/each}
    </ul>
  </section>
{/if}

<style>
  /* Its words stay near their row: a wide frame does not part a message from its tag and age (U-06). */
  .alerts { display: flex; flex-direction: column; height: 100%; max-width: 760px; overflow: hidden; }
  /* A dashboard's run frame: its counts and tiles take the frame's width, its rows keep to theirs. */
  .alerts.frame { max-width: none; }
  .alerts.frame > ul { max-width: 760px; }
  /* Its head: its name and count, then its counts, wrapping where they do not fit beside it. */
  .head { flex: none; display: flex; flex-wrap: wrap; align-items: center; column-gap: 8px; min-width: 0; }
  .tiles { flex: none; margin-bottom: 4px; }
  .tiles.strip { margin-bottom: 0; }
  h2 { flex: none; margin: 0; height: var(--row); line-height: var(--row); font-size: 12px; font-weight: 600; color: var(--element-neutral-color); text-transform: uppercase; letter-spacing: 0.04em; white-space: nowrap; overflow: hidden; }
  /* The lines take what the head leaves: the room the list measures. */
  ul { flex: 1 1 0; min-height: 0; list-style: none; margin: 0; padding: 0; }
  .unack { font-weight: 700; color: var(--element-active-color); text-transform: uppercase; letter-spacing: 0.03em; }
  .folds { display: flex; align-items: center; gap: 6px; }
  .folds .aggregate { flex: 1 1 0; min-width: 0; }
  /* A person's acknowledgement of what an aggregate folds, in the display window. */
  .ack { flex: none; height: 20px; padding: 0 6px; border: 1px solid var(--border-outline-color); border-radius: 3px; background: var(--container-section-color); color: var(--element-active-color); font: inherit; font-size: 11px; font-weight: 700; letter-spacing: 0.03em; white-space: nowrap; cursor: pointer; }
  .ack:hover { background: var(--flat-hover-background-color); }
  .ack:disabled { color: var(--element-disabled-color); cursor: progress; }
  .aggregate, .more { display: flex; align-items: center; gap: 6px; width: 100%; height: var(--row); margin: 0; padding: 0 0 0 26px; border: 0; background: none; color: var(--element-active-color); font: inherit; font-size: 12px; text-align: left; white-space: nowrap; overflow: hidden; }
  button.aggregate, button.more { cursor: pointer; }
  button.aggregate:hover, button.more:hover { background: var(--flat-hover-background-color); }
  button:focus-visible { outline: 2px solid var(--border-focus-color); outline-offset: -2px; }
  /* An aggregate of expected alerts is set apart by a dashed rule, never by an alarm colour. */
  .aggregate.expected { border-left: 2px dashed var(--border-outline-color); padding-left: 24px; }
  .aggregate .label { font-weight: 600; }
  .caret { margin-left: auto; color: var(--element-neutral-color); }
  p.more { color: var(--element-neutral-color); }
  .failure { flex: none; margin: 0; font-size: 12px; color: var(--element-neutral-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
</style>
