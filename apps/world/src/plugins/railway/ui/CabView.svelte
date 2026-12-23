<script lang="ts">
  import { untrack } from 'svelte'
  import { COMPONENT_SITE, LANDSCAPE_FRAME } from '../../../core/external-screens.ts'
  import type { SceneId } from '../../../core/model/index.ts'
  import { SITE_PATIENCE_MS, siteWord } from '../../../ui/site-frame.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { SightView, TrackView } from '../run/sight.ts'
  import { askRailway, oneAtATime } from './client.ts'

  /** The view from a train's cab: Synergon's page of Norway in a frame, told how the line lies and then, again and again, what can be seen from the train. */
  const { sceneId, train, dataRevision }: { readonly sceneId: SceneId; readonly train: string; readonly dataRevision: number } = $props()
  let frame = $state<HTMLIFrameElement | null>(null), phase = $state<'opening' | 'late' | 'ready'>('opening'), fault = $state<string>()
  let ready = false, track: Promise<TrackView> | undefined
  const say = (word: object): void => { frame?.contentWindow?.postMessage(word, COMPONENT_SITE) }
  const tell = oneAtATime(async () => {
    if (!ready) return
    try { say({ type: 'set', eye: { from: 'body', body: train }, vehicles: [], ...await askRailway<SightView>(sceneId, 'sight', { train }) }); fault = undefined } catch (error) { fault = error instanceof Error ? error.message : String(error) }
  })
  /** The page listens, for the first time or after it loaded again: the line first, then the train on it. */
  const greet = async (): Promise<void> => {
    try { say({ type: 'line', ...await (track ??= askRailway<TrackView>(sceneId, 'track')) }); ready = true; phase = 'ready'; await tell() } catch (error) { track = undefined; fault = error instanceof Error ? error.message : String(error) }
  }
  runOnMount(() => {
    const hear = (event: MessageEvent): void => { if (siteWord(event, frame?.contentWindow) === 'ready') void greet() }
    window.addEventListener('message', hear)
    const patience = window.setTimeout(() => { if (phase === 'opening') phase = 'late' }, SITE_PATIENCE_MS)
    return () => { window.removeEventListener('message', hear); window.clearTimeout(patience) }
  })
  $effect(() => { void dataRevision; void train; void untrack(tell) })
</script>

<div class="view">
  <iframe bind:this={frame} src={LANDSCAPE_FRAME} title="View from the cab" referrerpolicy="no-referrer"></iframe>
  {#if phase !== 'ready'}<p role="status">{phase === 'late' ? 'The view from the cab does not answer. The desk below works without it.' : 'Opening the view from the cab …'}</p>{/if}
  {#if fault !== undefined}<p class="fault" role="alert">{fault}</p>{/if}
</div>

<style>
  .view { position: relative; height: clamp(260px, 52vh, 720px); overflow: hidden; border: 1px solid var(--border); border-radius: 6px; background: var(--panel-strong); }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  p { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 16px; background: var(--panel); color: var(--muted); }
  .fault { inset: auto 0 0; padding: 8px 12px; color: var(--text); }
</style>
