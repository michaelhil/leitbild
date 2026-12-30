<script lang="ts">
  import { type Data, type Named, timeInWords } from '@leitbild/scenario'
  import TrackDiagram from '../../../plugins/railway/ui/TrackDiagram.svelte'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { lineSeen, sectionIn, signalIn, useInWords, withEndsFor } from '../line-seen.ts'
  import Messages from '../Messages.svelte'
  import Trains from '../Trains.svelte'

  /** The desk of a line: its diagram, on which routes are set from signal to signal, its trains, and what is said between it and them. */
  const { held, all, time: now, date, request }: PanelGiven = $props()
  const line = $derived(held.name.slice(0, held.name.lastIndexOf('/'))), seen = $derived(lineSeen(line, all))
  const messages = $derived((seen?.trains ?? []).flatMap(train => train.messages.map((one, n) => ({ ...one, n }))).sort((a, b) => b.time - a.time || b.n - a.n))

  let begin = $state<string | null>(null), looked = $state<string | null>(null), why = $state(''), said = $state<string>()
  const labelOf = (id: string): string => (seen === undefined ? id : signalIn(seen, id)), labelOfSection = (id: string): string => (seen === undefined ? id : sectionIn(seen, id))
  const picture = $derived(seen === undefined || begin === null ? seen : withEndsFor(seen, begin))
  /** Requests it; what is refused stands under the panel. */
  const tell = async (component: string, action: string, done: string, sent?: Named<Data>): Promise<boolean> => {
    const answer = await request(`${line}/${component}`, action, sent)
    said = answer.done ? done : undefined
    return answer.done
  }
  const signal = (id: string): void => {
    looked = null
    if (begin === null || begin === id) { begin = begin === id ? null : id; said = undefined; return }
    if (seen?.layout.routes.some(one => one.from === begin && one.to === id) !== true) {
      said = `No route leads straight from ${labelOf(begin)} to ${labelOf(id)}. Begin again at ${labelOf(id)}, or choose a signal with a dashed ring.`; begin = id; return
    }
    const from = begin
    begin = null
    void tell(`signals/${from}`, 'set route', `Route set: ${labelOf(from)} to ${labelOf(id)}.`, { to: `${line}/signals/${id}` })
  }
</script>

<div class="desk">
  {#if seen === undefined}<p class="quiet">The line is not told yet.</p>
  {:else}
    {#each seen.alarms as alarm, at (at)}<p class="alarm" class:critical={alarm.severity === 'critical'} role="alert">{alarm.text}</p>{/each}
    <div class="diagram"><TrackDiagram line={(picture ?? seen).layout} view={(picture ?? seen).view} mine {begin} section={looked} onSignal={signal} onSection={id => { looked = looked === id ? null : id; begin = null; why = '' }} /></div>
    <p aria-live="polite">
      {#if begin !== null}{said === undefined ? '' : `${said} `}Route from <strong>{labelOf(begin)}</strong>: choose the signal it ends at (dashed ring). <button type="button" onclick={() => { begin = null }}>Never mind</button>
      {:else if said !== undefined}{said}
      {:else}Set a route: click the signal it begins at, then the one it ends at. Square: stop. Triangle: go.{/if}
    </p>
    {#if looked !== null && seen.sections[looked] !== undefined}
      {@const id = looked}
      {@const its = seen.sections[id]!}
      <div class="row">
        <strong>{labelOfSection(id)}</strong> <span>{useInWords(its)}</span>
        {#if its.state === 'closed'}<button type="button" onclick={() => tell(`sections/${id}`, 'reopen', `Reopened: ${labelOfSection(id)}.`)}>Reopen</button>
        {:else}<input bind:value={why} maxlength="120" placeholder="Why" aria-label="Why it is closed" /><button type="button" onclick={() => tell(`sections/${id}`, 'close', `Closed: ${labelOfSection(id)}.`, { why })}>Close to trains</button>{/if}
      </div>
    {/if}
    <div class="columns">
      <div>
        <h3>Trains</h3>
        <Trains {seen} {now} {date}>
          {#snippet order(train)}{#if train.driven === 'by itself'}<button type="button" onclick={() => tell(`trains/${train.id}`, train.waits ? 'depart' : 'hold', train.waits ? `${train.label} may leave when its signal clears.` : `${train.label} is told to wait.`)}>{train.waits ? 'Let it leave' : 'Tell it to wait'}</button>{/if}{/snippet}
        </Trains>
        <h3>Routes set</h3>
        <ul>
          {#each seen.routes as route, at (at)}
            <li>{labelOf(route.from)} to {labelOf(route.to)} <span class="quiet">{route.is === 'setting' ? 'points moving' : route.is === 'passed' ? 'train on it' : route.is === 'leaving' ? `taken back, locked until ${timeInWords(route.until ?? 0, date)}` : 'set'}</span>
              {#if route.is === 'set' || route.is === 'setting'}<button type="button" onclick={() => tell(`signals/${route.from}`, 'take back', `Taken back: ${labelOf(route.from)} to ${labelOf(route.to)}.`)}>Take back</button>{/if}</li>
          {:else}<li class="quiet">None.</li>{/each}
        </ul>
      </div>
      <Messages {messages} own="the dispatcher" to={seen.trains.map(({ label }) => label)} ready={['How long do you need?', 'Wait for the other train at the next station', 'Understood']} {now} {date}
        say={(to, text) => tell(`trains/${seen?.trains.find(({ label }) => label === to)?.id}`, 'say', `Said to ${to}.`, { text })} />
    </div>
    <p class="quiet small">Signals are placed by our rule, not as in reality. Trains are invented. {seen.layout.attribution}</p>
  {/if}
</div>

<style>
  /* The names the railway's diagram has for the page's colours. */
  .desk { --border: var(--edge); --muted: var(--quiet); --panel-strong: var(--ground); --warning: #e0a100; --critical: var(--wrong); display: grid; gap: 8px; min-width: 0; font-size: 13px; }
  .diagram { overflow-x: auto; padding: 4px; border: 1px solid var(--edge); border-radius: 6px; background: var(--ground); }
  .alarm { padding: 6px 10px; border-left: 5px solid var(--warning); background: var(--ground); font-weight: 600; } .alarm.critical { border-left-color: var(--critical); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; } button, input { min-height: 28px; padding: 2px 9px; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 20px; } .columns > div { min-width: 0; overflow-x: auto; }
  h3 { font-size: 13px; } ul { list-style: none; } li { padding: 3px 0; }
  .small { font-size: 11px; }
</style>
