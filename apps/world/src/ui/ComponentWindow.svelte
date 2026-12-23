<script lang="ts">
  import { componentFrameHref, componentPageHref } from '../core/external-screens.ts'
  import type { ComponentWindowContent } from './component-window.ts'
  import { UNFRAMED_PRESENTATION, visibleRoom, type DisplayPresentation } from './embed/view-host.ts'
  import SiteFrame from './SiteFrame.svelte'
  import { runOnMount } from './svelte-lifecycle.svelte.ts'

  /** A shared component's 3D model over the page: Synergon's own page of it in a frame, this one's numbers beside it. */
  const { component, name, beside, host, onclosed }: ComponentWindowContent & { readonly onclosed: () => void } = $props()

  const MARGIN = 12
  /** Left free under it: the page's own bar (Alarms, Guide) floats there, over every display, and would cover the model's. */
  const FOOT = 88
  const MOST = { width: 1180, height: 820 }
  let dialog = $state<HTMLDialogElement | null>(null)
  let presentation = $state.raw<DisplayPresentation>(UNFRAMED_PRESENTATION)
  let viewport = $state.raw({ width: window.innerWidth, height: window.innerHeight })
  // It reads at 100 % whatever the display's zoom, inside the part of the page a person sees, as a faceplate does.
  const place = $derived.by(() => {
    const room = visibleRoom(presentation, viewport)
    const zoom = presentation.zoom
    const width = Math.min(MOST.width, room.width * zoom - 2 * MARGIN)
    const height = Math.min(MOST.height, room.height * zoom - MARGIN - FOOT)
    return { width, height, left: room.x + (room.width - width / zoom) / 2, top: room.y + (room.height - (height + FOOT - MARGIN) / zoom) / 2, scale: 1 / zoom }
  })
  const close = (): void => dialog?.close()
  const Beside = $derived(beside?.component)

  runOnMount(() => {
    const resized = (): void => { viewport = { width: window.innerWidth, height: window.innerHeight } }
    window.addEventListener('resize', resized)
    const unhost = host?.subscribe(next => { presentation = next; if (!next.shown) close() })
    dialog?.showModal()
    return () => { window.removeEventListener('resize', resized); unhost?.() }
  })
  // Escape is this window's while it is open: not the card's under it, nor the display's Back.
  const key = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<dialog bind:this={dialog} data-claims-escape aria-label={`${name} in 3D`} onclose={onclosed} onkeydown={key}
  style:left={`${place.left}px`} style:top={`${place.top}px`} style:width={`${place.width}px`} style:height={`${place.height}px`} style:transform={`scale(${place.scale})`}>
  <header>
    <h2>{name}</h2>
    <a href={componentPageHref(component)} target="_blank" rel="noopener">Open the full page ↗</a>
    <button type="button" aria-label="Close" title="Close" onclick={close}>×</button>
  </header>
  <div class="body">
    {#if Beside !== undefined && beside !== undefined}<div class="beside"><Beside {...beside.props} /></div>{/if}
    <SiteFrame src={componentFrameHref(component)} title={`${name}: 3D model`} opening="Opening the model…" unavailable="The model cannot be shown now. Close this and try again later." onleave={close} />
  </div>
</dialog>

<style>
  /* The map page's colours, or in a display its theme's: that page has none of the map's names. */
  dialog { position: fixed; margin: 0; padding: 0; box-sizing: border-box; max-width: none; max-height: none; transform-origin: 0 0; overflow: hidden; border: 1px solid var(--border, var(--border-divider-color)); border-radius: 10px; background: var(--panel, var(--container-global-color)); color: var(--text, var(--element-active-color)); box-shadow: 0 16px 48px rgba(16, 24, 40, .3); font-size: 13px; container-type: inline-size; }
  dialog[open] { display: flex; flex-direction: column; }
  dialog::backdrop { background: rgba(16, 24, 40, .35); }
  header { flex: none; display: flex; align-items: center; gap: 8px; padding-left: 14px; border-bottom: 1px solid var(--border, var(--border-divider-color)); }
  h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 14px; font-weight: 650; }
  a { display: inline-flex; align-items: center; min-height: 44px; padding: 0 8px; color: inherit; }
  button { flex: none; min-width: 44px; min-height: 44px; padding: 0; border: 0; background: transparent; color: inherit; font-size: 20px; line-height: 1; cursor: pointer; }
  a:focus-visible, button:focus-visible { outline: 2px solid var(--accent, var(--border-focus-color)); outline-offset: -3px; }
  .body { flex: 1; min-height: 0; display: flex; }
  .beside { flex: 0 0 380px; box-sizing: border-box; padding: 8px 12px; overflow-y: auto; border-right: 1px solid var(--border, var(--border-divider-color)); }
  @container (max-width: 860px) { .body { flex-direction: column; } .beside { flex: 0 1 auto; max-height: 35%; border-right: 0; border-bottom: 1px solid var(--border, var(--border-divider-color)); } }
</style>
