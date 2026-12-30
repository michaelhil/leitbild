<script lang="ts">
  import type { Reach } from '../panel.ts'
  import { HELD } from './alarm-sound.ts'
  import { COLUMN, type Choice, NARROW, PLACES, type Place, placesOn, shareAt, shareBy } from './large.ts'
  import PanelOf from './PanelOf.svelte'
  import { type Panel, calledIn, definitionOf } from './shown.ts'

  /** The large panels in one place: a bar to change between them and to say where they stand, and the one that is in front. The others go on
   *  behind it: a display that is not in front still holds how its values ran. */
  const { panels, silence, isSoundHeld, asks, front, place, share, folded, width, reach, reachIn, around, address, picks, folds, chooses }: {
    readonly panels: readonly Panel[]
    /** Stops the sound of an alarm, while there is one and the column with its own button is not seen. */
    readonly silence: (() => void) | undefined
    /** The browser does not let it sound yet: said beside `silence`. */
    readonly isSoundHeld: boolean
    /** What waits for an answer, on a page where the column may be behind something: what is said of it, and what brings it in sight. */
    readonly asks: { readonly words: string; readonly shows: () => void } | undefined
    /** The one in front, by the name of its component, or on a narrow page the column. */
    readonly front: string | undefined
    readonly place: Place; readonly share: number; readonly width: number
    /** Only this bar is there. */
    readonly folded: boolean
    readonly reach: Reach; readonly reachIn: (panel: Panel) => Reach
    /** The whole page: the border is drawn on it. */
    readonly around: () => DOMRect | undefined
    /** Where a panel stands on a page of its own. */
    readonly address: (panel: Panel) => string
    readonly picks: (name: string) => void; readonly folds: (is: boolean) => void
    readonly chooses: (choice: Choice) => void
  } = $props()
  const isNarrow = $derived(width <= NARROW), large = $derived(panels.find(({ held }) => held.name === front))
  /** Those that were in front once: one that nobody looked at yet is not begun. */
  let begun = $state.raw<ReadonlySet<string>>(new Set())
  $effect(() => { if (large !== undefined && !begun.has(large.held.name)) begun = new Set([...begun, large.held.name]) })
  const sized = (to: number): void => chooses(place === 'beside' ? { beside: to } : { across: to })
  let drawn = $state(false)
  const draw = (event: PointerEvent): void => { const box = around(); if (drawn && box !== undefined) sized(shareAt(place, box, event)) }
  const step = (event: KeyboardEvent): void => { const to = shareBy(place, event.key, share); if (to === undefined) return; event.preventDefault(); sized(to) }
</script>

<div class="large {folded ? 'folded' : place}" class:narrow={isNarrow}>
  <div class="bar">
    {#if !folded && place !== 'alone'}
      <button type="button" class="edge" aria-label="The border of the map: draw it, or press the arrow keys" title="Draw it to make room" onpointerdown={event => { drawn = true; event.currentTarget.setPointerCapture(event.pointerId) }} onpointermove={draw} onpointerup={() => { drawn = false }} onpointercancel={() => { drawn = false }} onkeydown={step}></button>
    {/if}
    <div class="names">
      {#if isNarrow}<button type="button" aria-pressed={!folded && front === COLUMN} onclick={() => picks(COLUMN)}>Session</button>{/if}
      {#if silence !== undefined}<button type="button" title="The sound stops. The alarms still ask, and a new one sounds again." onclick={silence}>Silence</button>{#if isSoundHeld}<span role="status">{HELD}</span>{/if}{/if}
      {#each panels as { held } (held.name)}<button type="button" title={held.name} aria-pressed={!folded && front === held.name} onclick={() => picks(held.name)}>{calledIn(held, definitionOf(held, reach.definitions))}</button>{/each}
      {#if asks !== undefined}<span role="status"><button type="button" class="asks" onclick={asks.shows}>{asks.words}</button></span>{/if}
    </div>
    {#if folded}<button type="button" onclick={() => folds(false)}>Show the panel</button>
    {:else}
      <button type="button" onclick={() => folds(true)}>{place === 'alone' ? 'Show the map' : 'Only the map'}</button>
      <label><span class="unseen">Where it stands</span><select value={place} onchange={event => chooses({ place: event.currentTarget.value as Place })}>{#each placesOn(width, large?.visual) as one (one)}<option value={one}>{PLACES[one]}</option>{/each}</select></label>
      {#if large !== undefined && !isNarrow}<a href={address(large)} target="_blank" rel="noopener">On a page of its own</a>{/if}
    {/if}
  </div>
  <div class="room" hidden={folded || large === undefined}>
    {#each panels.filter(({ held }) => held.name === front || begun.has(held.name)) as one (one.held.name)}<div class="one" hidden={one.held.name !== front}><PanelOf panel={one} reach={reachIn(one)} hasRoomOf={place === 'alone' && !isNarrow ? 'map' : undefined} /></div>{/each}
  </div>
</div>

<style>
  .large { position: relative; z-index: 1; display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); min-height: 0; min-width: 0; border-top: 1px solid var(--edge); background: var(--panel); }
  .across, .folded { grid-area: 2 / 2; } .beside { grid-area: 1 / 3; border-top: 0; border-left: 1px solid var(--edge); } .alone { grid-area: 1 / 2; border-top: 0; }
  .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 16px; border-bottom: 1px solid var(--edge); } .names { display: flex; flex: 1 1 auto; flex-wrap: wrap; gap: 6px; min-width: 0; }
  .bar button:not(.edge) { max-width: 100%; overflow: hidden; text-overflow: ellipsis; } [aria-pressed='true'] { border-color: var(--accent); color: var(--accent); font-weight: 600; } a { padding: 6px 4px; color: var(--accent); }
  .asks { border: 2px solid var(--accent); font-weight: 700; }
  .room { overflow: auto; padding: 14px 16px; } .room[hidden], .one[hidden] { display: none; }
  .edge { position: absolute; z-index: 1; inset: -5px 0 auto; min-height: 0; height: 10px; padding: 0; border: 0; background: none; cursor: row-resize; touch-action: none; } .edge:focus-visible { background: var(--accent); opacity: .5; }
  @media (hover: hover) { .edge:hover { background: var(--accent); opacity: .5; } }
  .beside .edge { inset: 0 auto 0 -5px; width: 10px; height: auto; cursor: col-resize; }
  /* Under a finger it is drawn by a grip in its middle, as high as all that is pressed; what stands in the bar lies over it. */
  .bar > :not(.edge) { position: relative; z-index: 2; }
  @media (pointer: coarse) {
    .edge { inset: -22px 30% auto; height: 44px; } .beside .edge { inset: 35% auto 35% -30px; width: 44px; }
    .edge::after { content: ''; position: absolute; inset: 0; width: 40px; height: 4px; margin: auto; border-radius: 2px; background: var(--quiet); } .beside .edge::after { width: 4px; height: 40px; }
  }
  .unseen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  /* On a narrow page the bar and what is in front stand in rows of the page itself, for the column stands there too. */
  .narrow { display: contents; } .narrow .bar { position: relative; z-index: 1; grid-area: 2 / 1; border-top: 1px solid var(--edge); background: var(--panel); } .narrow .room { position: relative; z-index: 1; grid-area: 3 / 1; background: var(--panel); }
</style>
