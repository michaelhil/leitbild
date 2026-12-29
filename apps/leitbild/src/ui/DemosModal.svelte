<script lang="ts">
  // "Try a demo" (plan v2 §5.3): the Modules' featured demos as a carousel. A
  // quiet header button switches the same modal to More scenes, the scenes the
  // Modules list beside their demos. Start is a scene link (`/?scene=<id>`):
  // the scene page starts its own session once it shows. The view switch and
  // the anchored top live in demos-view.ts.
  import { tick } from 'svelte'
  import type { ModuleFeaturedDefinition, ModuleListedDefinition } from '@leitbild/contracts'
  import Carousel from './Carousel.svelte'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  import { DEMOS_TITLE, demosModalTop, MORE_SCENES_TITLE, showDemos, showScenes, type DemosView } from './demos-view.ts'
  import {
    catalogueView, deepLinkedDemo, demoTagIcon, listedView, NO_SCENES_TEXT, readFeaturedCatalogue, sceneHref,
  } from './featured-catalogue.ts'
  import { errorDiagnostic, plainErrorText } from './error-text.ts'
  import { frontHere } from './front-lead.ts'
  import { CREDIT_LINK, CREDIT_TEXT } from './landing-content.ts'
  import { demoKey, type ModalCloseReason, type ModalRoute } from './modal-url.ts'
  import { supportsWebgl2 } from './webgl-support.ts'

  let {
    open = $bindable(false),
    demo = null,
    view: openView = 'demos',
    onclose,
    ondemochange,
    onviewchange,
    fallbackFocus,
  }: {
    open: boolean
    /** `?demos=<key>`: open at that demo (an unknown key opens the first, with a notice). */
    demo?: string | null
    /** `?scenes` opens the More scenes list. */
    view?: DemosView
    onclose?: (reason: ModalCloseReason) => void
    ondemochange?: (key: string) => void
    /** The header switch changed the view: the route to replace in the URL. */
    onviewchange?: (route: ModalRoute) => void
    fallbackFocus?: () => HTMLElement | null
  } = $props()

  type Load = { readonly kind: 'loading' } | { readonly kind: 'failed'; readonly text: string }
    | {
      readonly kind: 'ready'; readonly demos: ReadonlyArray<ModuleFeaturedDefinition>; readonly empty: string | null
      readonly scenes: ReadonlyArray<ModuleListedDefinition>; readonly scenesEmpty: string | null
    }

  const narrowQuery = typeof matchMedia === 'function' ? matchMedia('(max-width: 639px)') : null
  let narrow = $state(narrowQuery?.matches ?? false)
  $effect(() => {
    if (!narrowQuery) return
    const update = (): void => { narrow = narrowQuery.matches }
    narrowQuery.addEventListener('change', update)
    return () => narrowQuery.removeEventListener('change', update)
  })

  let load = $state<Load>({ kind: 'loading' })
  let initial = $state<{ index: number; notice: string | null }>({ index: 0, notice: null })
  let active = $state(0)
  let copyStatus = $state('')
  let carousel = $state<{ stop(): void; current(): number } | null>(null)
  let view = $state<DemosView>('demos')
  let modal = $state<{ focusTitle(): void; element(): HTMLDialogElement | null } | null>(null)
  let body = $state<HTMLElement | null>(null)
  let demosPane = $state<HTMLElement | null>(null)
  let scenesPane = $state<HTMLElement | null>(null)
  /** Once the list has shown, the modal's top edge stays where the demos view is centred. */
  let anchorTop = $state<number | null>(null)
  const webgl = supportsWebgl2()
  const earlier = frontHere() === 'earlier'
  const uid = `demos-${Math.random().toString(36).slice(2, 8)}`

  const demos = $derived(load.kind === 'ready' ? load.demos : [])
  const scenes = $derived(load.kind === 'ready' ? load.scenes : [])

  // The demos view's height measures the same whether it shows or is parked behind the list.
  const anchor = (): void => {
    const dialog = modal?.element()
    const row = body?.parentElement
    if (!dialog || !row || !demosPane || load.kind !== 'ready') return
    anchorTop = demosModalTop({ viewportHeight: innerHeight, chrome: dialog.offsetHeight - row.offsetHeight, demosBody: demosPane.scrollHeight })
  }
  $effect(() => {
    if (anchorTop === null) return
    addEventListener('resize', anchor)
    return () => removeEventListener('resize', anchor)
  })

  const switchView = async (next: DemosView): Promise<void> => {
    const route = next === 'scenes' ? showScenes({ busy: false, carousel }) : showDemos({ busy: false, carousel, demos })
    if (route === null || next === view) return
    anchor()
    view = next
    onviewchange?.(route)
    await tick()
    modal?.focusTitle()
  }

  const fetchCatalogue = async (): Promise<void> => {
    load = { kind: 'loading' }
    try {
      const catalogue = await readFeaturedCatalogue((input, init) => fetch(input, init))
      const shown = catalogueView(catalogue)
      const listed = listedView(catalogue)
      initial = deepLinkedDemo(shown.demos, demo)
      active = initial.index
      load = { kind: 'ready', ...shown, scenes: listed.scenes, scenesEmpty: listed.empty }
      // A list opened by deep link anchors once the parked demos view has laid out.
      if (view === 'scenes') {
        await tick()
        anchor()
      }
    } catch (error) {
      console.error('Featured catalogue failed', errorDiagnostic(error))
      load = { kind: 'failed', text: plainErrorText(error) }
    }
  }

  let wasOpen = false
  $effect(() => {
    if (open && !wasOpen) {
      copyStatus = ''
      view = openView
      anchorTop = null
      void fetchCatalogue()
    }
    wasOpen = open
  })

  const onModalClose = (reason: ModalCloseReason): void => { onclose?.(reason) }

  const copyLink = async (featured: ModuleFeaturedDefinition): Promise<void> => {
    try {
      await navigator.clipboard.writeText(new URL(sceneHref(featured.definition, earlier), location.href).href)
      copyStatus = 'Link copied.'
    } catch {
      copyStatus = 'Could not copy the link. Copy it from the address bar instead.'
    }
  }

  const sourcesOf = (featured: ModuleFeaturedDefinition) => {
    const preview = featured.previews[0]!
    const sources = [...preview.sources].sort((a, b) => a.width - b.width)
    return { preview, smallest: sources[0]!.path, srcset: sources.map(source => `${source.path} ${source.width}w`).join(', ') }
  }
</script>

{#snippet credit()}{CREDIT_TEXT} · <a href={CREDIT_LINK.href}>{CREDIT_LINK.label}</a>{/snippet}

{#snippet thumb(featured: ModuleFeaturedDefinition)}
  <img src={sourcesOf(featured).smallest} alt="" loading="lazy" decoding="async" width="128" height="80" />
{/snippet}

{#snippet webglLine()}
  {#if !webgl}
    <span class="where warn">Your browser cannot draw the map (WebGL 2 is off). Try a current desktop browser or an iPad.</span>
  {:else}
    <span class="where">Starts a fresh session of the scene for you. Sessions are public.</span>
  {/if}
{/snippet}

{#snippet slide(featured: ModuleFeaturedDefinition, index: number)}
  {@const media = sourcesOf(featured)}
  <div class="demo">
    <div class="media-col">
      <div class="media">
        <img src={media.smallest} srcset={media.srcset} sizes="(max-width: 900px) 96vw, 620px" alt={media.preview.alt}
          width={media.preview.width} height={media.preview.height} decoding="async"
          loading={index === initial.index && view === 'demos' ? 'eager' : 'lazy'} />
      </div>
    </div>
    <div class="info">
        <span class="lb-eyebrow accent">{featured.tags[0]}</span>
        <h3>{featured.title}</h3>
        <p class="summary">{featured.summary}</p>
        <span class="lb-eyebrow about-label">About this demo</span>
        <p class="about">{featured.about}</p>
        {#if featured.tags.length > 1}
          <ul class="tags" aria-label="Facts">
            {#each featured.tags.slice(1) as tag (tag)}<li class="lb-chip"><Icon name={demoTagIcon(tag)} size={14} />{tag}</li>{/each}
          </ul>
        {/if}
        <div class="start-row">
          <a class="lb-btn lb-btn-primary lb-btn-lg start" href={sceneHref(featured.definition, earlier)}><Icon name="play" />Start demo</a>
          {@render webglLine()}
        </div>
        <p class="phone-note">Demos are built for a desktop or iPad screen. Start anyway, or copy the link for later.
          <button class="inline-link" type="button" onclick={() => void copyLink(featured)}>Copy link</button></p>
    </div>
  </div>
{/snippet}

{#snippet headerSwitch()}
  {#if view === 'scenes'}
    <button class="switch" type="button" aria-label="Back to demos" aria-controls={`${uid}-body`}
      onclick={() => void switchView('demos')}><Icon name="left" size={18} />Demos</button>
  {:else if load.kind === 'ready' && scenes.length > 0}
    <button class="switch" type="button" aria-controls={`${uid}-body`}
      onclick={() => void switchView('scenes')}><Icon name="list" size={18} /><span class="long">More scenes</span><span class="short" aria-hidden="true">Scenes</span></button>
  {/if}
{/snippet}

{#snippet sceneList()}
  {#if load.kind === 'loading'}
    <p class="state">Loading scenes…</p>
  {:else if load.kind === 'failed'}
    <div class="state"><p role="alert">{load.text}</p><button class="lb-btn" type="button" onclick={() => void fetchCatalogue()}>Try again</button></div>
  {:else if load.scenesEmpty === NO_SCENES_TEXT}
    <div class="state"><p>{load.scenesEmpty}</p><button class="lb-btn" type="button" onclick={() => void switchView('demos')}>Back to demos</button></div>
  {:else if load.scenesEmpty}
    <div class="state"><p role="alert">{load.scenesEmpty}</p><button class="lb-btn" type="button" onclick={() => void fetchCatalogue()}>Try again</button></div>
  {:else}
    <div class="intro">
      <p>Scenes without a guided tour.</p>
      <p>{@render webglLine()}</p>
    </div>
    <ul class="rows" aria-label={MORE_SCENES_TITLE}>
      {#each scenes as listed (demoKey(listed.definition))}
        <li class="row">
          <div class="row-main">
            <div class="row-head">
              <h3>{listed.title}</h3>
              <ul class="row-tags" aria-label="Facts">
                {#each listed.tags as tag (tag)}<li class="lb-chip">{tag}</li>{/each}
              </ul>
            </div>
            <p class="row-summary">{listed.summary}</p>
          </div>
          <a class="lb-btn row-start" href={sceneHref(listed.definition, earlier)}><Icon name="play" size={14} />Start<span class="visually-hidden">{` ${listed.title}`}</span></a>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet phoneFooter()}
  {@const featured = demos[active]}
  {#if featured}
    <div class="phone-start">
      <a class="lb-btn lb-btn-primary lb-btn-lg" href={sceneHref(featured.definition, earlier)}><Icon name="play" />Start demo</a>
      {@render webglLine()}
    </div>
  {/if}
{/snippet}

<div class="anchor" style:--demos-top={anchorTop === null ? null : `${anchorTop}px`}>
<Modal bind:this={modal} bind:open title={view === 'scenes' ? MORE_SCENES_TITLE : DEMOS_TITLE} eyebrow="Demos" width="1160px" height="content"
  class="demos-modal{anchorTop === null ? '' : ' anchored'}" headerExtra={headerSwitch}
  onclose={onModalClose} {fallbackFocus} footer={narrow && view === 'demos' && load.kind === 'ready' && demos.length > 0 ? phoneFooter : undefined}
>
  <div class="demos-body" id={`${uid}-body`} bind:this={body}>
    <p class="visually-hidden" role="status">{copyStatus}</p>
    <!-- Parked (not removed) behind the list: the carousel keeps its slide and stays stopped. -->
    <div class="demos-pane" class:parked={view !== 'demos'} inert={view !== 'demos'} aria-hidden={view !== 'demos' ? 'true' : undefined} bind:this={demosPane}>
      {#if load.kind === 'loading'}
        <p class="state">Loading demos…</p>
      {:else if load.kind === 'failed'}
        <div class="state"><p role="alert">{load.text}</p><button class="lb-btn" type="button" onclick={() => void fetchCatalogue()}>Try again</button></div>
      {:else if load.empty}
        <p class="state">{load.empty}</p>
      {:else}
        {#if initial.notice}<p class="notice" role="status">{initial.notice}</p>{/if}
        {#key demos.length}
          <!-- Opens stopped: the slide never moves while someone reads it or reaches for a picker; Play rotates. -->
          <Carousel bind:this={carousel} items={demos} label="Demos" itemTitle={featured => featured.title} {slide} {thumb} {credit}
            nav="thumbs" variant="panel" noun="demo" startStopped navigationStops initialIndex={initial.index}
            onindexchange={(index, featured) => { active = index; ondemochange?.(demoKey(featured.definition)) }} />
        {/key}
      {/if}
    </div>
    {#if view === 'scenes'}
      <div class="scenes-pane" bind:this={scenesPane}>{@render sceneList()}</div>
    {/if}
  </div>
</Modal>
</div>

<style>
  .anchor { display: contents; }
  /* Once the list has shown, the top edge stays put and each view keeps its own height (full-screen sheets below 640 px). */
  @media (min-width: 640px) {
    .anchor :global(.lb-modal.demos-modal.anchored) { margin-top: var(--demos-top); margin-bottom: auto; max-height: calc(100dvh - var(--demos-top) - 16px); }
  }
  .demos-body { position: relative; }
  .demos-pane.parked { position: absolute; inset: 0 0 auto; height: 0; overflow: hidden; visibility: hidden; }

  /* The header switch: quiet text, never a second primary. */
  .switch { display: inline-flex; flex: none; align-items: center; gap: 6px; min-height: 40px; padding: 0 12px; border: 1px solid transparent; border-radius: var(--lb-r-md);
    background: transparent; color: var(--lb-ink-2); font: inherit; font-size: .875rem; font-weight: 600; white-space: nowrap; cursor: pointer; }
  @media (hover: hover) { .switch:hover { background: rgba(23, 32, 25, .06); color: var(--lb-ink); } }
  .switch:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: 2px; }

  /* More scenes: compact rows, no images. */
  .scenes-pane { display: grid; gap: 14px; padding: 20px 28px 22px; }
  .intro { display: grid; gap: 2px; }
  .intro p { margin: 0; color: var(--lb-ink-2); font-size: .9375rem; line-height: 1.5; }
  .rows { margin: 0; padding: 0; list-style: none; border: 1px solid var(--lb-line); border-radius: var(--lb-r-lg); background: var(--lb-surface); }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px 16px; min-height: 76px; padding: 14px 16px 14px 20px; }
  .row + .row { border-top: 1px solid var(--lb-line); }
  .row-main { display: grid; gap: 4px; min-width: 0; }
  .row-head { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; }
  .row h3 { margin: 0; color: var(--lb-ink); font-size: 1rem; line-height: 1.35; font-weight: 650; }
  .row-tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
  .row-tags .lb-chip { min-height: 22px; }
  .row-summary { max-width: 78ch; margin: 0; color: var(--lb-ink-2); font-size: .875rem; line-height: 1.5; }

  .state { display: grid; gap: 12px; justify-items: start; margin: 0; padding: 32px 28px; color: var(--lb-ink-2); }
  .state p { margin: 0; }
  .notice { margin: 0; padding: 10px 28px; border-bottom: 1px solid var(--lb-line); background: var(--lb-surface-2); color: var(--lb-ink-2); font-size: var(--lb-fs-small); }
  .demos-body :global(.lb-carousel .credit) { margin: 0; padding: 0 20px 14px; }

  .demo { display: grid; grid-template-columns: minmax(0, 56%) minmax(0, 1fr); min-width: 0; }
  .media-col { display: grid; align-content: center; padding: 20px; border-right: 1px solid var(--lb-line); background: var(--lb-surface-2); }
  .media { aspect-ratio: 16 / 10; overflow: hidden; border: 1px solid var(--lb-line); border-radius: var(--lb-r-md); background: var(--lb-surface-2); box-shadow: var(--lb-shadow-sm); }
  .media img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
  .info { display: grid; gap: 12px; align-content: start; min-width: 0; padding: 24px 28px; }
  .info h3 { margin: 0; font-size: 1.5rem; line-height: 1.2; font-weight: 750; letter-spacing: -.02em; }
  .accent { color: var(--lb-accent); }
  .summary { margin: 0; color: var(--lb-ink); font-size: 1.0625rem; line-height: 1.45; font-weight: 500; }
  .about-label { margin-top: 4px; }
  .about { margin: 0; color: var(--lb-ink-2); font-size: .9375rem; line-height: 1.6; }
  .tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; padding: 0; list-style: none; }
  .start-row { display: grid; gap: 8px; justify-items: start; margin-top: 6px; }
  .where { color: var(--lb-ink-3); font-size: var(--lb-fs-small); line-height: 1.45; }
  .where.warn { color: var(--lb-danger); }
  .inline-link { display: inline; min-height: 0; padding: 0; border: 0; border-radius: 3px; background: none; color: var(--lb-accent); font: inherit; font-weight: 600;
    text-decoration: underline; text-underline-offset: .18em; cursor: pointer; }
  .inline-link:hover { border: 0; color: var(--lb-brand-700); }
  .inline-link:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: 2px; }
  .phone-note { display: none; margin: 0; color: var(--lb-ink-3); font-size: var(--lb-fs-small); }

  /* Launch: replaces the text column only; the image and the modal size stay. */
  .phone-start { display: grid; gap: 6px; width: 100%; }
  .phone-start .lb-btn { width: 100%; }

  @media (max-width: 1080px) {
    .demo { grid-template-columns: minmax(0, 54%) minmax(0, 1fr); }
    .info { padding: 20px; }
    .info h3 { font-size: 1.3rem; }
    .about { font-size: .875rem; }
  }
  @media (max-width: 900px) {
    .demo { grid-template-columns: minmax(0, 1fr); }
    .media-col { padding: 12px; border-right: 0; border-bottom: 1px solid var(--lb-line); }
  }
  @media (max-width: 639px) {
    .info { padding: 16px; }
    .start-row { display: none; }
    .phone-note { display: block; }
    .scenes-pane { padding: 16px; }
    .row { grid-template-columns: minmax(0, 1fr); padding: 14px 16px; }
    .row-start { justify-self: start; min-height: 44px; }
  }
  /* iPhone SE / mini: "Scenes", still named "More scenes". */
  .short { display: none; }
  @media (max-width: 379px) {
    .long { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .short { display: inline; }
    .switch { padding: 0 8px; }
  }
  @media (pointer: coarse) {
    .switch { min-height: 44px; }
  }
  @media (forced-colors: active) {
    .switch:focus-visible { border-color: Highlight; }
  }
</style>
