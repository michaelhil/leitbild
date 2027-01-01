<script lang="ts">
  import type { SurfacePanelProps } from '../../../core/plugins/surface-panel.ts'
  import { DISPATCHER, trainDataOf } from '../../../engines/rail/laws/model.ts'
  import Seat from '../../../ui/Seat.svelte'
  import { clockAt, seatAt } from './client.ts'
  import CabView from './CabView.svelte'
  import { createDesk } from './desk.svelte.ts'
  import { EMERGENCY, handleSays, keyOf, MOST, protectionSays } from '../../../engines/rail/diagram/hand.ts'
  import Lamps from '../../../engines/rail/diagram/Lamps.svelte'
  import Messages from './Messages.svelte'

  const { sceneId, dataRevision, objects, onClose }: SurfacePanelProps = $props()
  const trains = $derived(objects.filter(object => trainDataOf(object) !== undefined))
  let chosen = $state<string>()
  // The train that is there to be driven by hand is the one offered first.
  const train = $derived(chosen ?? trains.find(object => trainDataOf(object)!.settings.driver === 'hand')?.id ?? trains[0]?.id)
  const desk = createDesk(() => sceneId, () => train, () => dataRevision)
  const { put, tell, does } = desk
  const view = $derived(desk.view), said = $derived(desk.said), mine = $derived(desk.mine), notch = $derived(desk.notch), forced = $derived(desk.forced)
  let cab = $state(false)
  const share = (kmh: number): number => Math.min(100, kmh / 1.6)
</script>

<section class="panel" aria-label="Train driver">
  <header>
    <h2>Train {view?.label ?? ''}</h2>
    {#if trains.length > 1 && !mine}<label>Look at <select value={train} onchange={event => { chosen = event.currentTarget.value }}>{#each trains as t (t.id)}<option value={t.id}>{t.label}</option>{/each}</select></label>{/if}
    {#if view !== undefined}<span class="clock">{clockAt(view.began, view.t, true)} UTC{view.paused ? ', paused' : ''}</span><span>Dispatcher: <strong>{view.dispatcher ?? 'automatic'}</strong></span>{/if}
    <button type="button" aria-pressed={cab} disabled={view?.here !== true && !cab} onclick={() => { cab = !cab }}>View from the cab</button>
    <button type="button" class="close" onclick={onClose} aria-label="Close">×</button>
  </header>
  {#if desk.fault !== undefined}<p role="alert">{desk.fault}</p>{/if}
  {#if view !== undefined && train !== undefined}
    {#if mine || !cab}<Seat {...seatAt(sceneId, train)} sits={view.seat} work="Drive this train" />{/if}
    {#if view.stuck !== null}<p class="alarm" role="alert">The train cannot go on: it has run into {view.stuck}. Begin the scene again.</p>{/if}
    {#if cab}<CabView {sceneId} {train} {dataRevision} {view} {notch} {does} {said} />{/if}
    <div class="desk">
      <div class="speed">
        <div class="big"><output>{Math.round(view.speedKmh)}</output> km/h</div>
        <div class="bar" role="img" aria-label="Speed {Math.round(view.speedKmh)}, allowed {view.limitKmh}"><i style:width="{share(view.speedKmh)}%"></i><b style:left="{share(view.limitKmh)}%"></b></div>
        <div>Allowed here: <strong>{view.limitKmh}</strong>{#if view.board !== null}. Next limit: <strong>{view.board.kmh}</strong> in {view.board.km.toFixed(1)} km{/if}</div>
        <div class="small">Kilometre {view.km === null ? '–' : view.km.toFixed(1)}</div>
      </div>
      <Lamps main={view.lamps.main} distant={view.lamps.distant} />
      <div class="stop" class:warns={view.stop.state === 'warns' || view.stop.state === 'slows' || view.awake === 'warns'} class:brakes={forced}>
        <div class="small">Train stop</div>
        <div class="shows">{view.stop.shows === null ? '– –' : view.stop.shows === 0 ? '00' : view.stop.shows}</div>
        <div aria-live="assertive">{protectionSays(view)}</div>
      </div>
      <div class="handle">
        <label for="railway-handle">Handle: <strong>{handleSays(notch)}</strong></label>
        <input id="railway-handle" type="range" min="-6" max="5" step="1" value={notch} disabled={!mine} aria-valuetext={handleSays(notch)} onchange={event => put(Number(event.currentTarget.value))} />
        <div class="buttons">
          <button type="button" disabled={!mine || notch <= EMERGENCY} onclick={() => put(notch - 1)}>− Brake <kbd>S</kbd></button>
          <button type="button" disabled={!mine} onclick={() => put(0)}>Roll</button>
          <button type="button" disabled={!mine || notch >= MOST} onclick={() => put(notch + 1)}>Power + <kbd>W</kbd></button>
        </div>
        <div class="buttons">
          <button type="button" disabled={!mine} onclick={() => does('brake')}>Full brake <kbd>{keyOf('brake')}</kbd></button>
          <button type="button" disabled={!mine} onclick={() => does('awake')}>Awake <kbd>{keyOf('awake')}</kbd></button>
          <button type="button" disabled={!mine || !forced} onclick={() => tell('brake.release')}>Let the forced brake go <kbd>{keyOf('release')}</kbd></button>
          {#if view.turn !== null}<button type="button" disabled={!mine || view.turn.leftS !== null} onclick={() => does('turn')}>Change ends <kbd>{keyOf('turn')}</kbd></button>{/if}
          <button type="button" class="emergency" disabled={!mine} onclick={() => put(EMERGENCY)}>Emergency brake <kbd>{keyOf('emergency')}</kbd></button>
        </div>
      </div>
    </div>
    {#if said !== undefined}<p role="alert">{said}</p>{/if}
    <div class="columns">
      <div><h3>Timetable</h3><ol>{#each view.timetable as stop (stop.station)}<li>{#if stop.at !== null}<time>{clockAt(view.began, stop.at * 1_000)}</time>{' '}{/if}{view.stations[stop.station] ?? stop.station}{stop.stops ? '' : ', drive through'}</li>{:else}<li>None</li>{/each}</ol></div>
      <Messages {sceneId} began={view.began} messages={view.messages} from={train} to={[{ id: DISPATCHER, label: 'the dispatcher' }]} {mine} ready={['Ready to leave', 'I stand at a signal at stop', 'I passed a signal at stop', 'Understood']} />
    </div>
    <footer>Signals are placed by our rule, not as in reality. The train knows only what the lamps have told it.</footer>
  {/if}
</section>

<style>
  .panel { position: absolute; z-index: 13; left: 16px; right: calc(16px + var(--panel-clear-right, 0px)); top: 16px; bottom: var(--launchers-clear, 88px); overflow: auto; box-sizing: border-box; padding: 12px 16px; color: var(--text); background: var(--panel); border: 1px solid var(--border); border-radius: 8px; box-shadow: 0 18px 44px rgba(15, 23, 42, .18); font-size: 13px; }
  header { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  h2 { margin: 0; font-size: 16px; } h3 { margin: 0 0 6px; font-size: 13px; }
  .clock { font-variant-numeric: tabular-nums; } .close { margin-left: auto; font-size: 18px; }
  .desk { display: flex; flex-wrap: wrap; align-items: center; gap: 20px 28px; margin: 12px 0; padding: 14px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel-strong); }
  .speed { min-width: 200px; } .big { font-size: 16px; } output { display: inline-block; min-width: 3ch; text-align: right; font-size: 46px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
  .bar { position: relative; height: 12px; margin: 8px 0; border: 1px solid var(--border); background: var(--panel); } .bar i { display: block; height: 100%; background: var(--accent); } .bar b { position: absolute; top: -4px; width: 3px; height: 20px; background: var(--text); }
  .small, footer { color: var(--muted); font-size: 11px; } footer { margin-top: 10px; }
  .stop { width: 190px; min-height: 92px; box-sizing: border-box; padding: 8px 12px; border: 2px solid var(--border); border-radius: 6px; background: var(--panel); } .shows { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .stop.warns { border-color: var(--warning); border-width: 4px; } .stop.brakes, .alarm { border: 4px solid var(--critical); } .alarm { padding: 8px 12px; font-weight: 600; }
  .handle { flex: 1; min-width: 290px; } .handle input { width: 100%; margin: 10px 0; }
  .buttons { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  button, select { min-height: 36px; padding: 4px 12px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; } button { cursor: pointer; } button[aria-pressed='true'] { border-color: var(--accent); border-width: 2px; } button:disabled { opacity: .45; cursor: default; }
  .emergency { border-width: 2px; border-color: var(--text); font-weight: 700; }
  kbd { margin-left: 4px; padding: 0 4px; border: 1px solid var(--border); border-radius: 3px; color: var(--muted); font: inherit; font-size: 11px; }
  .columns { display: grid; grid-template-columns: minmax(150px, 1fr) minmax(240px, 2fr); gap: 20px; } ol { margin: 0; padding: 0; list-style: none; }
</style>
