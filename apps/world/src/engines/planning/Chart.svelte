<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import type { Span } from './chart.ts'
  import type { Chart } from './seen.ts'

  /** Tasks as bars over the hours: a line for each crew, or a row for each task under its item. Every bar is a button and says in words what it shows. */
  const { chart, picked, pick, named, given }: { readonly chart: Chart; readonly picked: string | undefined; readonly pick: (task: string) => void
    /** The tasks that the answer read last names: they stand out. */
    readonly named: ReadonlySet<string>; readonly given: Pick<PanelGiven, 'choose' | 'toMap'> } = $props()
  const across = ({ left, width }: Span): string => `left:${left}%;width:max(${width}%,3px)`
  const LINE = 22
</script>

<div class="chart">
  <div class="inner">
    <div class="lane axis" aria-hidden="true">
      <span></span>
      <div class="track">
        {#each chart.axis.days as day, i (i)}<span class="day" style={across(day)}>{day.label}</span>{/each}
        {#each chart.axis.hours as hour (hour.left)}<span class="hour" style="left:{hour.left}%">{hour.label}</span>{/each}
      </div>
    </div>
    {#each chart.lanes as lane (lane.name)}
      {@const component = lane.component}{@const goes = component === undefined ? undefined : given.toMap?.(component)}
      <div class="lane {lane.sort}" role="group" aria-label={lane.label}>
        <span class="name">
          {#if lane.sort === 'task'}<button type="button" class="plain" aria-pressed={lane.name === picked} onclick={() => pick(lane.name)}>{lane.label}</button>
          {:else if component !== undefined}<button type="button" class="plain" title="Its card" onclick={() => given.choose(component)}>{lane.label}</button>
          {:else}{lane.label}{/if}
          {#if goes !== undefined}<button type="button" class="there" aria-label="Show {lane.label} on the map" onclick={goes}>On the map</button>{/if}
          {#if lane.note !== ''}<small class="quiet">{lane.note}</small>{/if}
        </span>
        <div class="track" style="min-height:{lane.lines * LINE + 6}px">
          {#each lane.away as span, i (i)}<i class="away" style={across(span)}></i>{/each}
          {#each lane.out as span, i (i)}<i class="out" style={across(span)} title={span.told}></i>{/each}
          {#each chart.axis.hours as hour (hour.left)}<i class="rule" style="left:{hour.left}%"></i>{/each}
          {#each chart.marks as mark, i (i)}<i class="due" class:must={mark.must} style="left:{mark.left}%"></i>{/each}
          {#if chart.now !== undefined}<i class="now" style="left:{chart.now}%"></i>{/if}
          {#each lane.bars as bar, i (i)}
            <button type="button" class="bar {bar.does === 'work' ? 'work' : bar.does === 'takes out' ? 'takes-out' : 'tests'}" class:late={bar.late} class:bought={bar.bought} class:picked={bar.task === picked} class:named={named.has(bar.task)}
              aria-pressed={bar.task === picked} aria-label={bar.told} title={bar.told} style="{across(bar)};top:{3 + bar.line * LINE}px" onclick={() => pick(bar.task)}>{bar.fixed ? '⚲ ' : ''}{lane.sort === 'task' ? '' : bar.label}</button>
          {/each}
        </div>
      </div>
    {/each}
  </div>
</div>
<p class="key quiet"><span class="swatch takes-out"></span>takes out <span class="swatch work"></span>work <span class="swatch tests"></span>tests and puts back <span class="swatch away"></span>not at work <span class="swatch out"></span>out of service <span class="swatch bought"></span>bought hours{#if chart.now !== undefined}{' '}<span class="line-key now"></span>now{/if}</p>
{#each chart.marks as mark, i (i)}<p class="key quiet"><span class="line-key due" class:must={mark.must}></span>{mark.label}</p>{/each}

<style>
  .chart { overflow-x: auto; } .inner { min-width: 640px; }
  .lane { display: grid; grid-template-columns: minmax(120px, 210px) minmax(0, 1fr); gap: 8px; border-top: 1px solid var(--edge); } .axis { border: 0; }
  .name { padding: 4px 0; overflow-wrap: anywhere; } small { display: block; font-size: 11px; }
  .item > .name { font-weight: 600; } .task > .name { padding-left: 12px; } .plain { min-height: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; white-space: normal; overflow-wrap: anywhere; } .plain:hover, .plain[aria-pressed='true'] { color: var(--accent); text-decoration: underline; } .there { min-height: 24px; padding: 1px 6px; font-size: 11px; font-weight: 400; }
  .track { position: relative; overflow: hidden; } .axis .track { height: 34px; } .axis .track span { position: absolute; overflow: hidden; white-space: nowrap; font-size: 11px; color: var(--quiet); }
  .day { top: 0; box-sizing: border-box; padding-left: 4px; border-left: 1px solid var(--edge); font-weight: 600; } .axis .hour { top: 17px; translate: -50% 0; overflow: visible; }
  i { position: absolute; top: 0; bottom: 0; pointer-events: none; }
  .away { background: repeating-linear-gradient(135deg, transparent 0 4px, var(--edge) 4px 5px); } .out { background: color-mix(in srgb, #d98a00 22%, transparent); }
  .rule { border-left: 1px solid color-mix(in srgb, var(--edge) 60%, transparent); } .now { border-left: 2px solid var(--accent); } .due { border-left: 2px dashed #b26a00; } .due.must { border-left: 2px solid var(--wrong); }
  .bar { position: absolute; height: 19px; min-height: 0; padding: 0 5px; overflow: hidden; border: 1px solid #fff; border-radius: 3px; color: #fff; font-size: 11px; line-height: 17px; text-align: left; text-overflow: ellipsis; }
  .work { background: #1f5fae; } .takes-out { background: #8a4b08; } .tests { background: #1c7047; } .bar.bought, .swatch.bought { border: 2px dashed #e0a100; } .bar.bought { line-height: 15px; } .late { outline: 2px solid var(--wrong); outline-offset: -1px; } .named { outline: 2px solid var(--accent); outline-offset: 1px; } .picked { outline: 3px solid #e0a100; outline-offset: -1px; }
  .key { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 11px; } .swatch { width: 14px; height: 11px; margin-left: 6px; box-sizing: border-box; border: 1px solid var(--edge); border-radius: 2px; } .line-key { height: 12px; margin: 0 4px 0 6px; }
</style>
