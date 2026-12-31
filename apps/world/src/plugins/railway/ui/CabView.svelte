<script lang="ts">
  import { untrack } from 'svelte'
  import { COMPONENT_SITE, LANDSCAPE_FRAME } from '../../../core/external-screens.ts'
  import type { SceneId } from '../../../core/model/index.ts'
  import { SITE_PATIENCE_MS, siteSaid, siteWord } from '../../../ui/site-frame.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { SightView, TrackView } from '../../../engines/rail/laws/run/sight.ts'
  import type { InsideAs } from '../../../core/plugins/protocol.ts'
  import type { DeskView } from './desk.svelte.ts'
  import { oneAtATime } from '../../../ui/person-at-page.ts'
  import Seat from '../../../ui/Seat.svelte'
  import { askRailway, clockAt, seatAt } from './client.ts'
  import { arrivedAt, askedIn, BUTTONS, deskSays, handleAt, handleSays, holdsTo, HORN, protectionSays, soundKey, standingSays, typesIn, type Does } from '../../../engines/rail/diagram/hand.ts'
  import Lamps from '../../../engines/rail/diagram/Lamps.svelte'

  /**
   * The view from a train's cab: Synergon's page of Norway in a frame, told how the line lies and then, again and again, what
   * can be seen from the train. Over it stands what the driver's desk shows. The handle in the picture is moved by the desk:
   * the picture says what a hand asks for, and is told where the handle stands.
   */
  const { sceneId, train, dataRevision, view, notch, does, said, page }: {
    readonly sceneId: SceneId; readonly train: string; readonly dataRevision: number
    readonly view: DeskView
    /** Where the handle stands, at once when a hand has moved it. */
    readonly notch: number
    readonly does: (what: Does) => void
    /** Why the last order was not done. */
    readonly said: string | undefined
    /** The view has the whole page, for whoever rides along or sits down to drive. */
    readonly page?: InsideAs
  } = $props()
  let frame = $state<HTMLIFrameElement | null>(null), place = $state<HTMLElement | null>(null), phase = $state<'opening' | 'late' | 'ready'>('opening'), fault = $state<string>(), large = $state(false), sound = $state(true)
  /** ms a browser has to give the whole screen. */
  const ANSWERS_MS = 700
  let ready = false, track: Promise<TrackView> | undefined, sight: SightView | undefined
  const mine = $derived(view.seat?.mine === true), forced = $derived(view.stop.state === 'brakes' || view.awake === 'brakes'), warns = $derived(!forced && (view.stop.state !== 'quiet' || view.awake === 'warns'))
  const arrived = $derived(arrivedAt(view)), standing = $derived(standingSays(view, notch, arrived)), holds = $derived(holdsTo(view))
  /** What stands on the two screens of the desk in the picture: the same the strip says. */
  const desk = $derived(deskSays(view, notch, clockAt))
  /** Where its run ends it stops; at the others it is due, and only a signal holds it. */
  /** Whoever only rides along is asked for no name before they want to drive. */
  let asks = $state(untrack(() => page !== 'ride'))
  const say = (word: object): void => { frame?.contentWindow?.postMessage(word, COMPONENT_SITE) }
  const show = (): void => {
    if (ready && sight !== undefined) say({ type: 'set', eye: { from: 'body', body: train, sound, desk, ...(mine ? { hand: { at: handleAt(notch), says: handleSays(notch), keys: [...BUTTONS.filter(b => b.id === 'release' ? forced : b.id !== 'turn' || !forced && view.turn?.leftS === null), HORN] } } : {}) }, vehicles: [], ...sight })
  }
  const tell = oneAtATime(async () => {
    if (!ready) return
    try { sight = await askRailway<SightView>(sceneId, 'sight', { train }); show(); fault = undefined } catch (error) { fault = error instanceof Error ? error.message : String(error) }
  })
  /** The page listens, for the first time or after it loaded again: the line first, then the train on it. */
  const greet = async (): Promise<void> => {
    try { say({ type: 'line', ...await (track ??= askRailway<TrackView>(sceneId, 'track')) }); ready = true; phase = 'ready'; await tell() } catch (error) { track = undefined; fault = error instanceof Error ? error.message : String(error) }
  }
  runOnMount(() => {
    const hear = (event: MessageEvent): void => {
      const from = frame?.contentWindow
      if (siteWord(event, from) === 'ready') { void greet(); return }
      const what = askedIn(siteSaid(event, from), train)
      if (what === 'sound') sound = !sound
      else if (what !== undefined) does(what)
    }
    const sized = (): void => {
      large = document.fullscreenElement === place
      // The screen came after all: the page is no longer needed.
      if (large && place?.matches(':popover-open')) { place.hidePopover(); place.popover = null }
    }
    // The picture reads M itself while it has the keys; this is for the page round it.
    const key = (event: KeyboardEvent): void => { if (soundKey(event) && !typesIn(event.target)) sound = !sound }
    window.addEventListener('keydown', key); window.addEventListener('message', hear); document.addEventListener('fullscreenchange', sized)
    const patience = window.setTimeout(() => { if (phase === 'opening') phase = 'late' }, SITE_PATIENCE_MS)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('message', hear); document.removeEventListener('fullscreenchange', sized); window.clearTimeout(patience) }
  })
  $effect(() => { void dataRevision; void train; void untrack(tell) })
  $effect(() => { void notch; void mine; void sound; void forced; void desk; untrack(show) })
  // Whoever sits down to drive has the picture's keys at once.
  $effect(() => { if (mine && phase === 'ready' && !untrack(() => typesIn(document.activeElement))) frame?.focus() })
  // On a page of its own whoever rides along has the picture's keys at once, and whoever comes to drive types the name.
  $effect(() => {
    if (page === undefined || phase !== 'ready' || untrack(() => mine || typesIn(document.activeElement))) return
    const name = page === 'drive' ? place?.querySelector<HTMLInputElement>('.seat-here input') : undefined
    if (name) name.focus(); else frame?.focus()
  })
  /** The whole screen; where the browser does not give that, refusing or never answering, the whole of World's own page. */
  const enlarge = async (): Promise<void> => {
    const at = place
    if (at === null) return
    if (document.fullscreenElement === at) await document.exitFullscreen()
    else if (at.matches(':popover-open')) { at.hidePopover(); at.popover = null; large = false }
    else {
      await Promise.race([at.requestFullscreen?.().catch(() => undefined), new Promise(done => { window.setTimeout(done, ANSWERS_MS) })])
      if (document.fullscreenElement !== at) { at.popover = 'manual'; at.showPopover(); large = true }
    }
    frame?.focus()
  }
</script>

<div class="view" class:page={page !== undefined} bind:this={place}>
  <p class="cover" aria-hidden="true">Loading the landscape …</p>
  <iframe bind:this={frame} src={LANDSCAPE_FRAME} title="View from the cab" referrerpolicy="no-referrer" allow="autoplay"></iframe>
  {#if phase !== 'ready'}<p class="cover" role="status">{phase === 'late' ? 'The view from the cab does not answer. The desk below works without it.' : 'Opening the view from the cab …'}</p>{/if}
  <div class="strip">
    <div class="speed" class:over={view.speedKmh > view.limitKmh + 1}><output>{Math.round(view.speedKmh)}</output> km/h<span>Limit <strong>{view.limitKmh}</strong>{#if view.board !== null}, <strong>{view.board.kmh}</strong> in {view.board.km.toFixed(1)} km{/if}</span></div>
    <div class="signals"><Lamps main={view.lamps.main} distant={view.lamps.distant} small />{#if holds !== undefined}<span class="holds">Train stop: <strong>{holds}</strong></span>{/if}</div>
    <div class="next"><span>{view.next === null ? 'Next station' : arrived ? 'Arrived at' : view.next.stops ? 'Stop at' : 'Drive through'}</span>{#if view.next === null}<strong>None</strong>{:else}<strong>{view.stations[view.next.station] ?? view.next.station}</strong><span>{view.next.at === null ? '' : `due ${clockAt(view.began, view.next.at * 1_000)}, `}{view.next.km < 0.1 ? 'here' : `${view.next.km.toFixed(1)} km`}</span>{/if}</div>
    <div class="right"><span>{clockAt(view.began, view.t, true)} UTC{view.paused ? ', paused' : ''}</span><span class="switches"><button type="button" aria-pressed={sound} aria-keyshortcuts="M" onclick={() => { sound = !sound; frame?.focus() }}>{sound ? 'Sound on' : 'Sound off'} <kbd>M</kbd></button><button type="button" onclick={enlarge}>{large ? 'Small picture' : 'Large picture'}</button></span></div>
  </div>
  {#if !mine}<div class="seat-here">{#if asks || view.seat !== null}<Seat {...seatAt(sceneId, train)} sits={view.seat} work="Drive this train" />{:else}<button type="button" onclick={() => { asks = true }}>Drive this train</button>{/if}</div>{/if}
  {#if forced || warns}<p class="protection" class:brakes={forced} role="status">{protectionSays(view)}</p>{:else if mine && standing !== undefined}<p class="protection hint" role="status">{standing}</p>{/if}
  {#if fault !== undefined || said !== undefined}<p class="fault" role="alert">{fault ?? said}</p>{/if}
</div>

<style>
  .view { position: relative; height: clamp(320px, 64vh, 900px); overflow: hidden; border: 1px solid var(--border); border-radius: 6px; background: var(--panel-strong); container: picture / inline-size; }
  .view:fullscreen { height: 100%; border: 0; border-radius: 0; }
  .view:popover-open { position: fixed; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; border-radius: 0; color: var(--text); }
  .view.page { height: 100%; border: 0; border-radius: 0; }
  /* Over the loading text, which shows as long as the frame has painted nothing: its page says it listens before that. */
  iframe { position: relative; display: block; width: 100%; height: 100%; border: 0; }
  p { margin: 0; }
  .cover { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; background: var(--panel); color: var(--muted); }
  /* What the driver needs stands over the picture and lets every hand through to it, but for its buttons. */
  .strip { position: absolute; inset: 8px 8px auto; display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; pointer-events: none; }
  .strip > div, .seat-here, .protection, .fault { padding: 6px 12px; border: 1px solid var(--border); border-radius: 6px; background: var(--panel); color: var(--text); }
  .strip span { color: var(--muted); font-size: 12px; } .strip span strong { color: var(--text); }
  .speed { min-width: 150px; } .speed span { display: block; } .speed output { display: inline-block; min-width: 3ch; text-align: right; font-size: 28px; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; } .speed.over { border: 2px solid var(--warning); padding: 5px 11px; }
.signals { max-width: 100%; box-sizing: border-box; } .holds { display: block; margin-top: 2px; }
  .next { display: grid; align-content: center; } .next strong { font-size: 15px; }
  .strip .right { display: grid; justify-items: end; align-content: center; gap: 4px; margin-left: auto; font-variant-numeric: tabular-nums; }
  .switches { display: flex; gap: 6px; } kbd { margin-left: 4px; color: var(--muted); font: inherit; }
  button { min-height: 28px; padding: 2px 10px; border: 1px solid var(--border); border-radius: 5px; background: var(--panel); color: var(--text); font: inherit; cursor: pointer; pointer-events: auto; }
  .seat-here { position: absolute; top: 92px; left: 50%; transform: translateX(-50%); max-width: calc(100% - 40px); box-sizing: border-box; }
  .protection { position: absolute; top: 92px; left: 50%; transform: translateX(-50%); border: 4px solid var(--warning); font-size: 18px; font-weight: 700; pointer-events: none; } .protection.brakes { border-color: var(--critical); } .protection.hint { border: 1px solid var(--border); font-size: 16px; }
  .fault { position: absolute; top: 150px; left: 50%; transform: translateX(-50%); max-width: calc(100% - 40px); pointer-events: none; }
  @container picture (max-width: 720px) { .seat-here, .protection { top: 156px; } .fault { top: 214px; } }
</style>
