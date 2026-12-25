<script lang="ts">
  import { COMPONENT_SITE } from '../core/external-screens.ts'
  import { SITE_PATIENCE_MS, siteWord, type SitePage } from './site-frame.ts'
  import { runOnMount } from './svelte-lifecycle.svelte.ts'

  /** A page of Synergon's in a frame, with what stands there until it says it listens. */
  interface Props {
    readonly src: string
    readonly title: string
    readonly opening: string
    readonly unavailable: string
    /** Escape was pressed in it, with nothing of its own left to undo. */
    readonly onleave?: () => void
    /** The page listens, for the first time or after it loaded again: from now on it can be told things. */
    readonly onready?: (page: SitePage) => void
  }
  const props: Props = $props()

  let frame = $state<HTMLIFrameElement | null>(null)
  let phase = $state<'opening' | 'late' | 'ready'>('opening')

  runOnMount(() => {
    const hear = (event: MessageEvent): void => {
      const word = siteWord(event, frame?.contentWindow)
      if (word === 'leave') props.onleave?.()
      if (word !== 'ready') return
      phase = 'ready'
      props.onready?.({ tell: message => { frame?.contentWindow?.postMessage(message, COMPONENT_SITE) }, focus: () => { frame?.focus() } })
    }
    window.addEventListener('message', hear)
    const patience = window.setTimeout(() => { if (phase === 'opening') phase = 'late' }, SITE_PATIENCE_MS)
    return () => {
      window.removeEventListener('message', hear)
      window.clearTimeout(patience)
    }
  })
</script>

<div class="view">
  <iframe bind:this={frame} src={props.src} title={props.title} referrerpolicy="no-referrer"></iframe>
  {#if phase !== 'ready'}<p role="status">{phase === 'late' ? props.unavailable : props.opening}</p>{/if}
</div>

<style>
  .view { flex: 1 1 auto; min-width: 0; min-height: 0; position: relative; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  p { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 16px; background: var(--panel, var(--container-global-color)); color: var(--muted, var(--element-neutral-color)); font-size: 13px; text-align: center; }
</style>
