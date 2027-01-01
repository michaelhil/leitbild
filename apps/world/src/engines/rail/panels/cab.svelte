<script lang="ts">
  import { type Data, type Named, timeInWords } from '@leitbild/scenario'
  import type { DriverView } from '../laws/run/views.ts'
  import { braked, createDeskKeys, type Does, EMERGENCY, handleSays, holdsTo, HORN, keyOf, MOST, protectionSays, standingSays, stepped, typesIn } from '../diagram/hand.ts'
  import Lamps from '../diagram/Lamps.svelte'
  import type { PanelGiven } from '../../../views/panel.ts'
  import Messages from '../Messages.svelte'

  /** The desk in the cab of a train: how fast it goes, the lamps in sight, what the train protection says, and the handle, by hand and by key. */
  const { held, all, time, date, request }: PanelGiven = $props()
  type Listed<T> = { readonly list?: readonly T[] } | null | undefined
  type Message = { readonly time: number; readonly from: string; readonly to: string; readonly text: string }
  type Stop = { readonly station: string; readonly due: number | null; readonly stops: boolean }
  type Next = Stop & { readonly 'to go': number; readonly last: boolean }
  const train = $derived(held.name.slice(0, held.name.lastIndexOf('/'))), is = $derived(all.get(train)?.variables ?? {}), told = $derived(is['train stop'] !== undefined)
  const speed = $derived(Number(is.speed ?? 0)), allowed = $derived(Number(is['speed allowed'] ?? 0)), next = $derived(is['next speed'] as { readonly speed: number; readonly 'to go': number } | null | undefined)
  const station = $derived((is['next station'] ?? undefined) as Next | undefined), stations = $derived((is.stations as unknown as Listed<Stop>)?.list ?? [])
  const messages = $derived([...(is.messages as unknown as Listed<Message>)?.list ?? []].reverse()), forced = $derived(is['train stop'] === 'brakes' || is.vigilance === 'brakes')
  const walks = $derived(typeof is['turned at'] === 'number' ? Math.max(0, Math.round(is['turned at'] - time)) : null)

  /** The handle where the hand has put it, until the train says where it is. */
  let hand = $state<number>(), puts = 0
  const notch = $derived(hand ?? Number(is.handle ?? 0))
  /** The same data in the words of the railway's own desk, which says it in sentences. */
  const view = $derived({
    speedKmh: speed, notch, awake: is.vigilance, turn: is['may turn'] === true ? { leftS: null } : walks === null ? null : { leftS: walks },
    lamps: { main: is['main signal'] ?? null, distant: is['distant signal'] ?? null },
    stop: { state: is['train stop'], shows: is['held to'] ?? null, creepKmh: is['creeps at'], past: is['past a stop'] === true },
  } as unknown as Pick<DriverView, 'speedKmh' | 'notch' | 'awake' | 'turn' | 'lamps' | 'stop'>)
  const arrived = $derived(speed === 0 && station?.last === true && station['to go'] < 100), waits = $derived(standingSays(view, notch, arrived)), holds = $derived(holdsTo(view))

  const tell = async (action: string, sent?: Named<Data>): Promise<boolean> => (await request(train, action, sent)).done
  const put = async (to: number): Promise<void> => {
    const mine = ++puts
    hand = Math.max(EMERGENCY, Math.min(MOST, to))
    const done = await tell('set handle', { notch: hand })
    // The look that stays open tells it a moment after the answer.
    setTimeout(() => { if (mine === puts) hand = undefined }, done ? 500 : 0)
  }
  const does = (what: Does): void => {
    if (what === 'up' || what === 'down') { const to = stepped(notch, what); if (to !== notch) void put(to) }
    else if (what === 'brake') { if (braked(notch) !== notch) void put(braked(notch)) }
    else if (what === 'emergency') void put(EMERGENCY)
    else if (what === 'awake') void tell('press awake')
    else if (what === 'turn') void tell('change ends')
    else if (forced) void tell('release brake')
  }
  const read = createDeskKeys(() => notch)
  $effect(() => {
    const key = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.isComposing || typesIn(event.target)) return
      // The horn is heard by others too, so it is no key of the train's own desk.
      const isHorn = event.code === HORN.key && !event.ctrlKey && !event.metaKey && !event.altKey, what = isHorn ? undefined : read(event)
      if (what === null) return
      // A button that has the focus is not pressed by the key as well.
      event.preventDefault(), event.stopPropagation()
      if (isHorn && !event.repeat) void tell('sound horn')
      if (what !== undefined) does(what)
    }
    window.addEventListener('keydown', key, { capture: true })
    return () => { window.removeEventListener('keydown', key, { capture: true }) }
  })
  /** A number that is not told is not 0. */
  const whole = (x: Data | undefined): string => (typeof x === 'number' ? String(Math.round(x)) : 'not set')
  const share = (kmh: number): number => Math.min(100, kmh / 1.6)
  const kilometres = (metres: number): string => `${(metres / 1000).toFixed(1)} km`
</script>

<div class="desk">
  {#if !told}<p class="quiet">The train is not told yet.</p>
  {:else}
    {#if is['ran into']}<p class="alarm" role="alert">The train cannot go on: it has run into {is['ran into']}. Begin the scenario again.</p>{/if}
    <div>
      <h3>Train {all.get(train)?.parameters?.label}</h3>
      <p class="big"><output>{whole(is.speed)}</output>{typeof is.speed === 'number' ? ' km/h' : ''}{#if typeof is.keeps === 'number' && is.keeps > 0}<span class="quiet small">{' '}keeps {whole(is.keeps)} km/h</span>{/if}</p>
      <div class="bar" role="img" aria-label="Speed {whole(is.speed)}, allowed {whole(is['speed allowed'])}"><i style:width="{share(speed)}%"></i><b style:left="{share(allowed)}%"></b></div>
      <p>Allowed here: <strong>{whole(is['speed allowed'])}</strong>{typeof is['speed allowed'] === 'number' ? ' km/h' : ''}{#if next}. Then <strong>{next.speed}</strong> km/h in {kilometres(next['to go'])}{/if}</p>
      <p class="quiet">{is.station ? `${is.station}, ` : ''}kilometre {typeof is.kilometre === 'number' ? is.kilometre.toFixed(1) : '–'}</p>
      {#if station !== undefined}<p>{arrived ? 'Arrived at' : station.stops ? 'Stop at' : 'Drive through'} <strong>{station.station}</strong>{arrived ? '' : `, ${station['to go'] < 100 ? 'here' : kilometres(station['to go'])}`}</p>{/if}
    </div>
    <Lamps main={view.lamps.main} distant={view.lamps.distant} small />
    {#if waits !== undefined}<p><strong>{waits}</strong></p>{/if}
    <div class="stop" class:warns={is['train stop'] === 'warns' || is['train stop'] === 'slows' || is.vigilance === 'warns'} class:brakes={forced}>
      <p class="quiet">Train stop{holds === undefined ? '' : `: ${holds}`}</p>
      <p aria-live="assertive"><strong>{protectionSays(view)}</strong></p>
    </div>
    <div>
      <label for="{train} handle">Handle: <strong>{hand === undefined && typeof is.handle !== 'number' ? 'not set' : handleSays(notch)}</strong></label>
      <input id="{train} handle" type="range" min={EMERGENCY} max={MOST} step="1" value={notch} aria-valuetext={hand === undefined && typeof is.handle !== 'number' ? 'not set' : handleSays(notch)} onchange={event => put(event.currentTarget.valueAsNumber)} />
      <div class="row">
        <button type="button" disabled={notch <= EMERGENCY} onclick={() => put(notch - 1)}>− Brake <kbd>S</kbd></button>
        <button type="button" onclick={() => put(0)}>Roll</button>
        <button type="button" disabled={notch >= MOST} onclick={() => put(notch + 1)}>Power + <kbd>W</kbd></button>
        <button type="button" onclick={() => does('brake')}>Full brake <kbd>{keyOf('brake')}</kbd></button>
        <button type="button" class:asked={is.vigilance === 'warns'} onclick={() => does('awake')}>Awake <kbd>{keyOf('awake')}</kbd></button>
        <button type="button" onclick={() => tell('sound horn')}>Horn <kbd>H</kbd></button>
        {#if forced}<button type="button" onclick={() => does('release')}>Let the forced brake go <kbd>{keyOf('release')}</kbd></button>{/if}
        {#if is['may turn'] === true}<button type="button" onclick={() => does('turn')}>Change ends <kbd>{keyOf('turn')}</kbd></button>{/if}
        <button type="button" class="emergency" onclick={() => put(EMERGENCY)}>Emergency brake <kbd>{keyOf('emergency')}</kbd></button>
      </div>
    </div>
    <details open><summary>Timetable</summary><ol>{#each stations as stop, at (at)}<li>{#if stop.due !== null}<span class="quiet">{timeInWords(stop.due, date, time)}</span>{' '}{/if}{stop.station}{stop.stops ? '' : ', drive through'}</li>{:else}<li class="quiet">None.</li>{/each}</ol></details>
    <Messages {messages} own={String(all.get(train)?.parameters?.label)} to={['the dispatcher']} ready={['Ready to leave', 'I stand at a signal at stop', 'I passed a signal at stop', 'Understood']} now={time} {date} say={(_to, text) => tell('say', { text })} />
    <p class="quiet small">Signals are placed by our rule, not as in reality. The train knows only what the lamps have told it.</p>
  {/if}
</div>

<style>
  .desk { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; min-width: 0; font-size: 13px; }
  output { display: inline-block; min-width: 3ch; font-size: 40px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; text-align: right; } .big { font-size: 16px; }
  h3 { font-size: 14px; } .bar { position: relative; height: 12px; margin: 8px 0; border: 1px solid var(--edge); } .bar i { display: block; height: 100%; background: var(--accent); } .bar b { position: absolute; top: -4px; width: 3px; height: 20px; background: var(--text); }
  .desk :global(.lamps) { flex-wrap: wrap; }
  .stop { min-height: 48px; padding: 8px 12px; border: 2px solid var(--edge); border-radius: 6px; } .stop.warns { border-color: #e0a100; } .stop.brakes, .alarm { border-color: var(--wrong); }
  .alarm { padding: 8px 12px; border: 2px solid var(--wrong); font-weight: 600; } input[type='range'] { width: 100%; padding: 0; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; } .row button { min-height: 32px; padding: 2px 9px; } .asked { outline: 3px solid #e0a100; } .emergency { border: 2px solid var(--text); font-weight: 700; }
  kbd { margin-left: 4px; padding: 0 4px; border: 1px solid var(--edge); border-radius: 3px; color: var(--quiet); font: inherit; font-size: 11px; } ol { list-style: none; } .small { font-size: 11px; }
</style>
