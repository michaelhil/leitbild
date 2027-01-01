<script lang="ts">
  import { untrack } from 'svelte'
  import type { SurfacePanelProps } from '../../../core/plugins/surface-panel.ts'
  import type { DispatcherView, LineView } from '../../../engines/rail/laws/run/views.ts'
  import { DISPATCHER } from '../../../engines/rail/laws/model.ts'
  import { markOf, oneAtATime } from '../../../ui/person-at-page.ts'
  import Seat from '../../../ui/Seat.svelte'
  import { askRailway, clockAt, orderRailway, seatAt } from './client.ts'
  import Messages from './Messages.svelte'
  import TrackDiagram from '../../../engines/rail/diagram/TrackDiagram.svelte'

  const { sceneId, dataRevision, onClose }: SurfacePanelProps = $props()
  let line = $state.raw<LineView>(), view = $state.raw<DispatcherView & { readonly began: string }>(), fault = $state<string>(), said = $state<{ readonly text: string; readonly refused: boolean }>()
  let begin = $state<string | null>(null), section = $state<string | null>(null), why = $state('')
  const refresh = oneAtATime(async () => {
    try {
      line ??= await askRailway<LineView>(sceneId, 'line')
      view = await askRailway(sceneId, 'dispatcher', { holder: markOf(sceneId) }); fault = undefined
    } catch (error) { fault = error instanceof Error ? error.message : String(error) }
  })
  // Asks again whenever the railway says that something has changed.
  $effect(() => { void dataRevision; void untrack(refresh) })

  const mine = $derived(view?.seat?.mine === true)
  const labelOf = (id: string): string => line?.signals.find(s => s.id === id)?.label ?? id
  const routeLabel = (id: string): string => line?.routes.find(r => r.id === id)?.label ?? id
  const tell = async (order: Parameters<typeof orderRailway>[1], input: object, done: string): Promise<void> => {
    const refused = await orderRailway(sceneId, order, input)
    said = refused === undefined ? { text: done, refused: false } : { text: refused, refused: true }; void refresh()
  }
  const signal = (id: string): void => {
    section = null
    if (!mine) { said = { text: 'Take the dispatcher\'s seat to set routes', refused: true }; return }
    if (begin === null || begin === id) { begin = begin === id ? null : id; said = undefined; return }
    const route = line?.routes.find(r => r.from === begin && r.to === id)
    if (route === undefined) { said = { text: `No route leads straight from ${labelOf(begin)} to ${labelOf(id)}. Begin again at ${labelOf(id)}, or choose a signal with a dashed ring`, refused: true }; begin = id; return }
    begin = null; void tell('route.set', { route: route.id }, `Route set: ${route.label}`)
  }
  const late = (due: number, expected: number): string => { const min = Math.round((expected - due) / 60_000); return min === 0 ? 'on time' : min > 0 ? `${min} min late` : `${-min} min early` }
  const looked = $derived(section === null ? undefined : line?.sections.find(s => s.id === section))
</script>

<section class="panel" aria-label="Train dispatcher">
  <header>
    <h2>{line?.label ?? 'Railway'}</h2>
    {#if view !== undefined}<span class="clock">{clockAt(view.began, view.t, true)} UTC{view.paused ? ', paused' : ''}</span>{/if}
    <button type="button" class="close" onclick={onClose} aria-label="Close">×</button>
  </header>
  {#if fault !== undefined}<p class="refused" role="alert">{fault}</p>{/if}
  {#if line !== undefined && view !== undefined}
    <Seat {...seatAt(sceneId, DISPATCHER)} sits={view.seat} work="Direct the trains" />
    {#if view.seat === null}<p>Dispatcher: <strong>automatic</strong>. It sets the routes while nobody sits here. Those it has set stay when you take the seat.</p>{/if}
    {#if view.alarms.length > 0}<ul class="alarms" role="alert">{#each view.alarms as alarm (alarm.id)}<li class={alarm.severity}>{alarm.text}</li>{/each}</ul>{/if}
    <div class="diagram"><TrackDiagram {line} {view} {mine} {begin} {section} onSignal={signal} onSection={id => { section = section === id ? null : id; begin = null; why = '' }} /></div>
    <p class="hint" aria-live="polite">
      {#if begin !== null}Route from <strong>{labelOf(begin)}</strong>: choose the signal it ends at (dashed ring). <button type="button" onclick={() => { begin = null }}>Never mind</button>
      {:else if said !== undefined}<span class:refused={said.refused}>{said.text}</span>
      {:else}{#if mine}Set a route: click the signal it begins at, then the one it ends at.{/if} Square: stop. Triangle: go.{/if}
    </p>
    {#if looked !== undefined}
      {@const now = view.sections[looked.id]!}
      <div class="looked">
        <strong>{looked.label}</strong>
        <span>{now.state === 'free' ? 'free' : now.state === 'taken' ? `taken by ${now.trains.join(', ')}` : now.state === 'closed' ? `closed by ${now.who}${now.why ? `: ${now.why}` : ''}` : now.state === 'set' ? `held for a route, set by ${now.who}` : `safety stretch, held by ${now.who}`}</span>
        {#if mine}
          {#if now.state === 'closed'}<button type="button" onclick={() => tell('section.reopen', { section: looked.id }, `Reopened: ${looked.label}`)}>Reopen</button>
          {:else}<input bind:value={why} maxlength="120" placeholder="Why" aria-label="Why it is closed" /><button type="button" onclick={() => tell('section.close', { section: looked.id, why }, `Closed: ${looked.label}`)}>Close to trains</button>{/if}
        {/if}
      </div>
    {/if}
    <div class="columns">
      <div>
        <h3>Trains</h3>
        <table>
          <thead><tr><th>Train</th><th>Where</th><th>Driver</th><th>Next, expected</th><th></th></tr></thead>
          <tbody>
            {#each view.trains as t (t.id)}
              <tr>
                <td><strong>{t.label}</strong> {t.direction === 'down' ? '→' : '←'}</td>
                <td>{t.stands ?? (t.section === null ? 'not here yet' : line.sections.find(s => s.id === t.section)?.label)}</td>
                <td>{t.driver}{t.held ? ', told to wait' : ''}</td>
                <td>{#each t.forecast as f (f.station)}<div>{line.stations.find(s => s.id === f.station)?.label} {clockAt(view.began, f.expectedMs)}{#if f.dueMs !== null}{' '}<small>({late(f.dueMs, f.expectedMs)})</small>{/if}</div>{:else}<small>nothing further</small>{/each}</td>
                <td>{#if mine && t.driver === 'automatic'}<button type="button" onclick={() => tell('train.order', { train: t.id, order: t.held ? 'depart' : 'hold' }, t.held ? `${t.label} may leave when its signal clears` : `${t.label} is told to wait`)}>{t.held ? 'Let it leave' : 'Tell it to wait'}</button>{/if}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <h3>Routes set</h3>
        <ul class="routes">
          {#each view.routes as r (r.id)}
            <li>{routeLabel(r.id)} <small>{r.state === 'setting' ? 'points moving' : r.state === 'set' ? `by ${r.by}` : r.state === 'passed' ? 'train on it' : `taken back, locked until ${clockAt(view.began, r.untilMs ?? view.t, true)}`}</small>
              {#if mine && (r.state === 'set' || r.state === 'setting')}<button type="button" onclick={() => tell('route.cancel', { route: r.id }, `Taken back: ${routeLabel(r.id)}`)}>Take back</button>{/if}</li>
          {:else}<li><small>None</small></li>{/each}
        </ul>
      </div>
      <Messages {sceneId} began={view.began} messages={view.messages} from={DISPATCHER} to={view.trains.map(({ id, label }) => ({ id, label }))} {mine} ready={['How long do you need?', 'Wait for the other train at the next station', 'Understood']} />
    </div>
    <footer>Signals are placed by our rule, not as in reality. Trains are invented. {line.attribution}</footer>
  {/if}
</section>

<style>
  .panel { position: absolute; z-index: 12; left: 16px; right: calc(16px + var(--panel-clear-right, 0px)); top: 16px; bottom: var(--launchers-clear, 88px); overflow: auto; box-sizing: border-box; padding: 12px 16px; color: var(--text); background: var(--panel); border: 1px solid var(--border); border-radius: 8px; box-shadow: 0 18px 44px rgba(15, 23, 42, .18); font-size: 13px; }
  header { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  h2 { margin: 0; font-size: 16px; } h3 { margin: 0 0 6px; font-size: 13px; }
  .clock { font-variant-numeric: tabular-nums; }
  .close { margin-left: auto; font-size: 18px; }
  .diagram { overflow-x: auto; margin: 8px 0 0; padding: 4px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel-strong); }
  .hint { min-height: 30px; margin: 6px 0; }
  .refused { font-weight: 600; }
  .alarms { margin: 8px 0; padding: 0; list-style: none; }
  .alarms li { margin: 4px 0; padding: 6px 10px; border-left: 5px solid var(--warning); background: var(--panel-strong); font-weight: 600; }
  .alarms li.critical { border-left-color: var(--critical); }
  .looked { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 6px 0 10px; }
  .columns { display: grid; grid-template-columns: minmax(0, 3fr) minmax(240px, 2fr); gap: 20px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th { text-align: left; color: var(--muted); font-weight: 500; } td, th { padding: 4px 8px 4px 0; border-top: 1px solid var(--border); vertical-align: top; } th { border-top: 0; }
  .routes { margin: 0; padding: 0; list-style: none; } .routes li { padding: 3px 0; }
  small { color: var(--muted); }
  button, input { min-height: 28px; padding: 2px 9px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; }
  button { cursor: pointer; }
  footer { margin-top: 10px; color: var(--muted); font-size: 11px; }
  @media (max-width: 760px) { .columns { grid-template-columns: 1fr; } }
</style>
