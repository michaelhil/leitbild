<script lang="ts">
  import type { Data, Named } from '@leitbild/scenario'
  import type { DispatcherView, LineView } from '../../../plugins/railway/run/views.ts'
  import TrackDiagram from '../../../plugins/railway/ui/TrackDiagram.svelte'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { timeInWords } from '../../../views/visuals.ts'
  import Messages from '../Messages.svelte'

  /** The desk of a line: its diagram, on which routes are set from signal to signal, its trains, and what is said between it and them. */
  const { held, all, time: now, date, request }: PanelGiven = $props()
  type Listed<T> = { readonly list?: readonly T[] } | null | undefined
  type Route = { readonly from: string; readonly to: string; readonly is: string; readonly until?: number }
  type Stop = { readonly station: string; readonly expected: number; readonly due: number | null }
  type Message = { readonly time: number; readonly from: string; readonly to: string; readonly text: string }
  const lastOf = (name: unknown): string => String(name).slice(String(name).lastIndexOf('/') + 1)
  const list = <T,>(data: unknown): readonly T[] => (data as Listed<T>)?.list ?? []

  const line = $derived(held.name.slice(0, held.name.lastIndexOf('/'))), own = $derived(all.get(line)?.variables ?? {}), layout = $derived(own.layout as unknown as LineView | undefined)
  /** Each component of one sort on the line, by the last part of its name. */
  const each = (sort: string): (readonly [string, Named<Data>])[] => (all.get(`${line}/${sort}`)?.contains ?? []).map(name => [lastOf(name), { ...all.get(name)?.parameters, ...all.get(name)?.variables }] as const)
  const by = <T,>(sort: string, tell: (is: Named<Data>) => T): Readonly<Record<string, T>> => Object.fromEntries(each(sort).map(([id, is]) => [id, tell(is)]))
  const sections = $derived(by('sections', is => ({ state: is.use as DispatcherView['sections'][string]['state'], trains: is.trains as string[], who: is['held by'], why: is.why })))
  const trains = $derived(each('trains').map(([id, is]) => ({
    id, label: String(is.label), direction: is.direction, driven: String(is.driven), waits: is.waits === true, trouble: is.trouble,
    section: is.section ? lastOf(is.section) : null, expected: list<Stop>(is.expected), messages: list<Message>(is.messages),
  })))
  /** What the diagram of the railway draws. */
  const view = $derived({
    sections, points: by('points', is => is.lies), signals: by('signals', is => is.shows), crossings: by('crossings', is => is.barriers),
    trains: trains.map(({ id, label, section }) => ({ id, label, section, here: section !== null })),
  } as unknown as DispatcherView)
  const whole = $derived(layout !== undefined && layout.sections.every(({ id }) => sections[id] !== undefined))
  const routes = $derived(list<Route>(own.routes)), alarms = $derived(list<{ readonly text: string; readonly severity: string }>(own.alarms))
  const messages = $derived(trains.flatMap(train => train.messages.map((one, n) => ({ ...one, n }))).sort((a, b) => b.time - a.time || b.n - a.n))

  let begin = $state<string | null>(null), looked = $state<string | null>(null), why = $state(''), said = $state<string>()
  const labelOf = (id: string): string => layout?.signals.find(one => one.id === id)?.label ?? id
  const labelOfSection = (id: string): string => layout?.sections.find(one => one.id === id)?.label ?? id
  /** Requests it; what is refused stands under the panel. */
  const tell = async (component: string, action: string, done: string, sent?: Named<Data>): Promise<boolean> => {
    const answer = await request(`${line}/${component}`, action, sent)
    said = answer.done ? done : undefined
    return answer.done
  }
  const signal = (id: string): void => {
    looked = null
    if (begin === null || begin === id) { begin = begin === id ? null : id; said = undefined; return }
    if (layout?.routes.some(one => one.from === begin && one.to === id) !== true) {
      said = `No route leads straight from ${labelOf(begin)} to ${labelOf(id)}. Begin again at ${labelOf(id)}, or choose a signal with a dashed ring.`; begin = id; return
    }
    const from = begin
    begin = null
    void tell(`signals/${from}`, 'set route', `Route set: ${labelOf(from)} to ${labelOf(id)}.`, { to: `${line}/signals/${id}` })
  }
  const late = ({ due, expected }: Stop): string => {
    const minutes = Math.round((expected - (due ?? expected)) / 60)
    return minutes === 0 ? 'on time' : minutes > 0 ? `${minutes} min late` : `${-minutes} min early`
  }
  const clock = (time: number): string => timeInWords(time, date, now).slice(0, -3)
  const useOf = ({ state: use, trains: there, who, why: because }: (typeof sections)[string]): string =>
    use === 'taken' ? `taken by ${there.join(', ')}` : use === 'closed' ? `closed by ${who}${because ? `: ${because}` : ''}` : use === 'set' ? `held for a route, set by ${who}` : use === 'safety' ? `safety stretch, held by ${who}` : 'free'
</script>

<div class="desk">
  {#if layout === undefined || !whole}<p class="quiet">The line is not told yet.</p>
  {:else}
    {#each alarms as alarm (alarm.text)}<p class="alarm" class:critical={alarm.severity === 'critical'} role="alert">{alarm.text}</p>{/each}
    <div class="diagram"><TrackDiagram line={layout} {view} mine {begin} section={looked} onSignal={signal} onSection={id => { looked = looked === id ? null : id; begin = null; why = '' }} /></div>
    <p aria-live="polite">
      {#if begin !== null}{said === undefined ? '' : `${said} `}Route from <strong>{labelOf(begin)}</strong>: choose the signal it ends at (dashed ring). <button type="button" onclick={() => { begin = null }}>Never mind</button>
      {:else if said !== undefined}{said}
      {:else}Set a route: click the signal it begins at, then the one it ends at. Square: stop. Triangle: go.{/if}
    </p>
    {#if looked !== null && sections[looked] !== undefined}
      {@const id = looked}
      {@const now = sections[id]!}
      <div class="row">
        <strong>{labelOfSection(id)}</strong> <span>{useOf(now)}</span>
        {#if now.state === 'closed'}<button type="button" onclick={() => tell(`sections/${id}`, 'reopen', `Reopened: ${labelOfSection(id)}.`)}>Reopen</button>
        {:else}<input bind:value={why} maxlength="120" placeholder="Why" aria-label="Why it is closed" /><button type="button" onclick={() => tell(`sections/${id}`, 'close', `Closed: ${labelOfSection(id)}.`, { why })}>Close to trains</button>{/if}
      </div>
    {/if}
    <div class="columns">
      <div>
        <h3>Trains</h3>
        <table>
          <thead><tr><th>Train</th><th>Where</th><th>Driven</th><th>Next, expected</th><th></th></tr></thead>
          <tbody>
            {#each trains as train (train.id)}
              <tr>
                <td><strong>{train.label}</strong> {train.direction === 'down' ? '→' : '←'}</td>
                <td>{train.trouble ?? (train.section === null ? 'not here yet' : labelOfSection(train.section))}</td>
                <td>{train.driven}{train.waits ? ', told to wait' : ''}</td>
                <td>{#each train.expected.slice(0, 3) as stop (stop.station)}<div>{stop.station} {clock(stop.expected)}{#if stop.due !== null}{' '}<span class="quiet">({late(stop)})</span>{/if}</div>{:else}<span class="quiet">nothing further</span>{/each}</td>
                <td>{#if train.driven === 'by itself'}<button type="button" onclick={() => tell(`trains/${train.id}`, train.waits ? 'depart' : 'hold', train.waits ? `${train.label} may leave when its signal clears.` : `${train.label} is told to wait.`)}>{train.waits ? 'Let it leave' : 'Tell it to wait'}</button>{/if}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <h3>Routes set</h3>
        <ul>
          {#each routes as route (`${route.from} ${route.to}`)}
            <li>{labelOf(route.from)} to {labelOf(route.to)} <span class="quiet">{route.is === 'setting' ? 'points moving' : route.is === 'passed' ? 'train on it' : route.is === 'leaving' ? `taken back, locked until ${timeInWords(route.until ?? 0, date)}` : 'set'}</span>
              {#if route.is === 'set' || route.is === 'setting'}<button type="button" onclick={() => tell(`signals/${route.from}`, 'take back', `Taken back: ${labelOf(route.from)} to ${labelOf(route.to)}.`)}>Take back</button>{/if}</li>
          {:else}<li class="quiet">None.</li>{/each}
        </ul>
      </div>
      <Messages {messages} own="the dispatcher" to={trains.map(({ label }) => label)} ready={['How long do you need?', 'Wait for the other train at the next station', 'Understood']} {now} {date}
        say={(to, text) => tell(`trains/${trains.find(({ label }) => label === to)?.id}`, 'say', `Said to ${to}.`, { text })} />
    </div>
    <p class="quiet small">Signals are placed by our rule, not as in reality. Trains are invented. {layout.attribution}</p>
  {/if}
</div>

<style>
  /* The names the railway's diagram has for the page's colours. */
  .desk { --border: var(--edge); --muted: var(--quiet); --panel-strong: var(--ground); --warning: #e0a100; --critical: var(--wrong); display: grid; gap: 8px; min-width: 0; font-size: 13px; }
  .diagram { overflow-x: auto; padding: 4px; border: 1px solid var(--edge); border-radius: 6px; background: var(--ground); }
  .alarm { padding: 6px 10px; border-left: 5px solid var(--warning); background: var(--ground); font-weight: 600; } .alarm.critical { border-left-color: var(--critical); }
  .row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; } button, input { min-height: 28px; padding: 2px 9px; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 20px; } .columns > div { min-width: 0; overflow-x: auto; }
  h3 { font-size: 13px; } table { width: 100%; margin-bottom: 10px; border-collapse: collapse; } ul { list-style: none; } li { padding: 3px 0; }
  th { text-align: left; color: var(--quiet); font-weight: 500; } td { border-top: 1px solid var(--edge); } td, th { padding: 4px 8px 4px 0; vertical-align: top; }
  .small { font-size: 11px; }
</style>
