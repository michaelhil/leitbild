<script lang="ts">
  import type { DispatcherView, LineView } from '../laws/run/views.ts'
  import { layOut, pathText } from './diagram.ts'

  const { line, view, mine, begin, section, onSignal, onSection }: {
    line: LineView; view: DispatcherView; mine: boolean
    /** The signal a route is being begun at, and the section looked at. */
    begin: string | null; section: string | null
    onSignal: (id: string) => void; onSection: (id: string) => void
  } = $props()
  /** How far a signal stands from its track: clear of a train's number. */
  const OFF = 17
  const drawn = $derived(layOut(line))
  const ends = $derived(new Set(begin === null ? [] : line.routes.filter(r => r.from === begin).map(r => r.to)))
  const says = { free: 'free', set: 'route set', safety: 'safety stretch', taken: 'taken', closed: 'closed' } as const
  const shows = { stop: 'stop', reduced: 'proceed, reduced speed', proceed: 'proceed' } as const
  const press = (event: KeyboardEvent, act: () => void): void => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); act() } }
</script>

<svg viewBox="0 0 {drawn.width} {drawn.height}" style:min-width="{Math.round(drawn.width * 0.8)}px" role="group" aria-label="Track diagram: {line.label}">
  {#each drawn.stations as s (s.id)}<text class="station" x={s.x} y="20" text-anchor="middle">{s.label}</text>{/each}
  {#each drawn.sections as s (s.id)}
    {@const now = view.sections[s.id]!}
    <!-- A long train lies in more than one section; its number stands once, where its front is. -->
    {@const words = view.trains.filter(t => t.here && t.section === s.id).map(t => t.label).join(' ')}
    <g class="section {now.state}" class:looked={section === s.id} role="button" tabindex="0" aria-label="{s.label}: {says[now.state]}{now.trains.length > 0 ? ` by ${now.trains.join(', ')}` : ''}" onclick={() => onSection(s.id)} onkeydown={event => press(event, () => onSection(s.id))}>
      {#each s.lines as { way, leg }, n (n)}<path class="touch" d={pathText(way)} /><path class="rail" class:aside={leg !== undefined && view.points[leg.points] !== leg.lies && view.points[leg.points] !== 'moving'} d={pathText(way)} />{/each}
      {#if words !== ''}
        <rect class="plate" x={s.middle[0] - words.length * 4.4 - 6} y={s.middle[1] - 10} width={words.length * 8.8 + 12} height="20" rx="3" /><text class="number" x={s.middle[0]} y={s.middle[1] + 4.5} text-anchor="middle">{words}</text>
      {:else if now.state === 'closed'}<path class="cross" d="M{s.middle[0] - 6} {s.middle[1] - 6}l12 12m0 -12l-12 12" />{/if}
    </g>
  {/each}
  {#each drawn.points as p (p.id)}
    {@const lies = view.points[p.id]!}
    <g class="points" class:moving={lies === 'moving'}><title>{p.label}: {lies === 'moving' ? 'moving' : lies === 'main' ? 'straight on' : 'to the side'}</title>
      <circle cx={p.at[0]} cy={p.at[1]} r="3" />
      {#if lies !== 'moving'}<path d={pathText([p.at, lies === 'main' ? p.main : p.side])} />{/if}
    </g>
  {/each}
  {#each drawn.crossings as c (c.id)}
    {@const now = view.crossings[c.id]!}
    <g class="crossing"><title>{c.label}: barriers {now === 'closed' ? 'down' : now === 'open' ? 'up' : now === 'closing' ? 'going down' : 'going up'}</title>
      <path d="M{c.at[0] - 3} {c.at[1] - 9}v18m6 -18v18" />{#if now === 'closed'}<path class="down" d="M{c.at[0] - 7} {c.at[1] - 9}h14m-14 18h14" />{/if}
    </g>
  {/each}
  {#each drawn.signals as s (s.id)}
    {@const side = s.direction === 'down' ? 1 : -1}
    {@const now = view.signals[s.id]!}
    {#if s.kind === 'end'}<path class="end" d="M{s.at[0]} {s.at[1] - 7}v14" />
    {:else}
      <g class="signal" class:begin={begin === s.id} class:may={ends.has(s.id)} class:idle={!mine} transform="translate({s.at[0]} {s.at[1] + side * OFF}) scale({side} {side})" role="button" tabindex="0"
        aria-label="Signal {s.label}: {shows[now]}{ends.has(s.id) ? '; end the route here' : ''}" onclick={() => onSignal(s.id)} onkeydown={event => press(event, () => onSignal(s.id))}>
        <circle class="touch" r="14" /><circle class="ring" r="11" />
        <path class="mast" d="M-8 -5v10" />
        {#if now === 'stop'}<rect class="stop" x="-4" y="-4.5" width="9" height="9" />{:else}<path class="go" d="M-5 -6L8 0L-5 6Z" />{#if now === 'reduced'}<path class="slow" d="M-2 -2.6v5.2" />{/if}{/if}
      </g>
      <text class="name" x={s.at[0]} y={s.at[1] + side * OFF + (side === 1 ? 17 : -10)} text-anchor="middle">{s.label.split(' ').at(-1)}</text>
    {/if}
  {/each}
</svg>

<style>
  svg { display: block; width: 100%; height: auto; font: 11px system-ui, sans-serif; }
  .station { fill: var(--text); font-size: 13px; font-weight: 600; }
  .touch { fill: none; stroke: transparent; stroke-width: 22; }
  circle.touch { fill: transparent; stroke: none; }
  .rail { fill: none; stroke: var(--muted); stroke-width: 2; }
  .section, .signal { cursor: pointer; outline: none; }
  .section.set .rail { stroke: var(--accent); stroke-width: 5; }
  .section.safety .rail { stroke: var(--accent); stroke-width: 4; stroke-dasharray: 5 4; }
  .section.taken .rail { stroke: var(--text); stroke-width: 8; }
  .section.closed .rail { stroke: var(--muted); stroke-width: 5; stroke-dasharray: 2 5; }
  /* The leg the points do not lie to: held with its section, but no part of the way. */
  .section:not(.closed) .rail.aside { stroke: var(--muted); stroke-width: 2; stroke-dasharray: none; }
  .section.looked .rail, .section:focus-visible .rail { filter: drop-shadow(0 0 3px var(--accent)); }
  .plate { fill: var(--text); }
  .number { fill: var(--panel); font-size: 13px; font-weight: 700; }
  .cross { stroke: var(--text); stroke-width: 2.5; }
  .points circle { fill: var(--text); }
  .points path { stroke: var(--text); stroke-width: 3; }
  .points.moving circle { fill: var(--panel); stroke: var(--text); stroke-width: 2; }
  .crossing path { stroke: var(--muted); stroke-width: 1.5; }
  .crossing .down { stroke: var(--text); stroke-width: 2.5; }
  .end, .mast { stroke: var(--text); stroke-width: 2.5; }
  .stop { fill: var(--panel); stroke: var(--text); stroke-width: 2; }
  .go { fill: var(--accent); stroke: var(--accent); }
  .slow { stroke: var(--panel); stroke-width: 2; }
  .ring { fill: none; stroke: none; }
  .signal:hover:not(.idle) .ring, .signal:focus-visible .ring { stroke: var(--muted); stroke-width: 1.5; }
  .signal.may .ring { stroke: var(--accent); stroke-width: 2; stroke-dasharray: 3 2; }
  .signal.begin .ring { stroke: var(--accent); stroke-width: 3; }
  .name { fill: var(--muted); font-size: 10px; pointer-events: none; }
</style>
