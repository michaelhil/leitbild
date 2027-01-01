<script lang="ts">
  // The landing page at / (plan v2 §2–§3): top bar, hero with the owner's
  // tagline and a 6-slide carousel, the scenes this browser opened, the map
  // credit and the footer. It owns the modal deep links (?demos, ?scenes,
  // ?guide) and loads each modal on demand. A demo is a scene link.
  import { onMount, type Component } from 'svelte'
  import { version } from '../../package.json'
  import Carousel from './Carousel.svelte'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  import Wordmark from './Wordmark.svelte'
  import { frontHere, listWords, otherFront, pictureLead, pictureSays, plainLine, slidesOf } from './front-lead.ts'
  import {
    CREDIT_LINK, CREDIT_TEXT, FACTS, FOOTER_NOTE, HERO_IMAGE_HEIGHT_960, HERO_IMAGE_SIZES, HERO_IMAGE_WIDTHS,
    LANDING_TITLE, LICENCE_LINK, TAGLINE, heroLinkRoute, heroSrcset, slidesToLoad, type HeroSlide,
  } from './landing-content.ts'
  import { createModalUrl, isDemosModalRoute, modalRouteUrl, NO_MODAL, type ModalCloseReason, type ModalRoute } from './modal-url.ts'
  import { browserRecentScenes, recentHref } from './recent-scenes.ts'

  const recent = browserRecentScenes().recent()
  const modalUrl = createModalUrl(window)
  // Where the new pages come first, a link to a demo is followed, and the Host leads it to the new one; else it opens the modal here.
  const front = frontHere(), says = listWords(front), other = otherFront(front), slides = slidesOf(front)
  const isFollowed = (next: ModalRoute): boolean => front === 'new' && isDemosModalRoute(next)
  const popup = (next: ModalRoute): 'dialog' | undefined => (isFollowed(next) ? undefined : 'dialog')

  // Hero images, by file stem and width.
  const imageUrls = import.meta.glob('./assets/landing/*.webp', { eager: true, query: '?url', import: 'default' })
  const imagesOf = (slide: HeroSlide): { src: string; srcset: string } => {
    const urls = new Map(HERO_IMAGE_WIDTHS.map(width => [width, imageUrls[`./assets/landing/${slide.image}-${width}.webp`] ?? '']))
    return { src: urls.get(960) ?? '', srcset: heroSrcset(urls) }
  }

  let route = $state<ModalRoute>(modalUrl.route())
  let demosOpen = $state(false)
  let guideOpen = $state(false)
  let menuOpen = $state(false)
  let DemosModal = $state<Component<any> | null>(null)
  let GuideModal = $state<Component<any> | null>(null)
  let tryButton = $state<HTMLElement | null>(null)
  let guideButton = $state<HTMLElement | null>(null)

  let current = $state(0)
  let shown = $state(new Set<number>([0]))
  let idle = $state(false)
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
  const loaded = $derived(slidesToLoad({ count: slides.length, current, shown, idle, saveData }))

  $effect(() => { demosOpen = isDemosModalRoute(route) })
  $effect(() => { guideOpen = route.kind === 'guide' })
  $effect(() => {
    if (isDemosModalRoute(route) && !DemosModal) void import('./DemosModal.svelte').then(module => { DemosModal = module.default })
    if (route.kind === 'guide' && !GuideModal) void import('./GuideModal.svelte').then(module => { GuideModal = module.default })
  })

  /** Opening a modal pushes its parameter. */
  const openRoute = (next: ModalRoute): void => {
    modalUrl.open(next)
    route = next
  }
  const routeHref = (next: ModalRoute): string => modalRouteUrl(next, location.href)
  const onRouteClick = (next: ModalRoute) => (event: MouseEvent): void => {
    if (isFollowed(next) || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    openRoute(next)
  }
  // × / Esc / backdrop remove the parameter; Back already did when the close is programmatic.
  const onModalClose = (reason: ModalCloseReason): void => {
    if (reason === 'programmatic') return
    modalUrl.close()
    route = NO_MODAL
  }
  const fromMenu = (next: ModalRoute) => (): void => {
    menuOpen = false
    if (isFollowed(next)) return
    openRoute(next)
  }

  onMount(() => {
    document.title = LANDING_TITLE
    const unsubscribe = modalUrl.subscribe(next => {
      route = next
    })
    // The next slide's image loads after the page has loaded and gone idle (C12).
    const whenIdle = (): void => {
      const request = (window as Window & { requestIdleCallback?: (callback: () => void) => number }).requestIdleCallback
      if (request) request(() => { idle = true })
      else setTimeout(() => { idle = true }, 200)
    }
    if (document.readyState === 'complete') whenIdle()
    else addEventListener('load', whenIdle, { once: true })
    return () => {
      unsubscribe()
      modalUrl.destroy()
      removeEventListener('load', whenIdle)
    }
  })
</script>

{#snippet heroSlide(slide: HeroSlide, index: number)}
  {@const image = imagesOf(slide)}
  {@const target = heroLinkRoute(slide.link)}
  {@const lead = pictureLead(front, slide.link, location.href)}
  <div class="slide-media">
    {#if loaded.has(index)}
      <img src={image.src} srcset={image.srcset} sizes={HERO_IMAGE_SIZES} alt={slide.alt} width="960" height={HERO_IMAGE_HEIGHT_960}
        decoding="async" loading={index === 0 ? 'eager' : 'lazy'} fetchpriority={index === 0 ? 'high' : undefined} />
    {/if}
  </div>
  <div class="caption">
    <span class="lb-eyebrow">{slide.eyebrow}</span>
    <h2>{slide.title}</h2>
    <p>{pictureSays(front, slide)}</p>
    <a class="lb-text-link" href={lead.href} aria-haspopup={popup(target)} onclick={onRouteClick(target)}
    >{lead.says}{#if slide.link.kind === 'guide'}<span class="visually-hidden">: {slide.title}</span>{/if}<Icon name="arrow" size={15} /></a>
  </div>
{/snippet}

{#snippet credit()}{CREDIT_TEXT} · <a href={CREDIT_LINK.href}>{CREDIT_LINK.label}</a>{/snippet}

<a class="lb-skip-link" href="#main">Skip to content</a>

<header class="bar">
  <Wordmark tone="dark" mark href="/" label="Leitbild.ai home" />
  <nav class="nav" aria-label="Main">
    <div class="wide">
      <a class="nav-link" href={routeHref({ kind: 'guide', page: 'start', card: null })} aria-haspopup="dialog"
        onclick={onRouteClick({ kind: 'guide', page: 'start', card: null })}><Icon name="compass" />Getting started</a>
      <a class="nav-link" href={routeHref({ kind: 'demos', demo: null })} aria-haspopup={popup({ kind: 'demos', demo: null })}
        onclick={onRouteClick({ kind: 'demos', demo: null })}><Icon name="demos" />{says.list}</a>
      <a class="nav-link" href="/wiki"><Icon name="book" /><span class="wiki-label">Wiki</span></a>
    </div>
    <button class="nav-link menu" type="button" aria-haspopup="dialog" onclick={() => { menuOpen = true }}><Icon name="dots" />Menu</button>
    <a class="nav-link ask" href={routeHref({ kind: 'guide', page: 'ask', card: null })} aria-haspopup="dialog"
      title="Ask the Leitbild Assistant" onclick={onRouteClick({ kind: 'guide', page: 'ask', card: null })}><Icon name="ai" />Ask</a>
  </nav>
</header>

<main id="main" class="landing" tabindex="-1">
  <section class="hero" aria-labelledby="hero-title">
    <div class="hero-grid">
      <div class="copy">
        <div class="titles">
          <h1 id="hero-title"><Wordmark size="hero" /></h1>
          <p class="tagline">{#each TAGLINE as part}{#if 'strong' in part}<strong>{part.text}</strong>{:else}{part.text}{/if}{/each}</p>
        </div>
        <p class="plain">{plainLine(front)}</p>
        <div class="ctas">
          <a bind:this={tryButton} class="lb-btn lb-btn-primary lb-btn-lg" href={routeHref({ kind: 'demos', demo: null })} aria-haspopup={popup({ kind: 'demos', demo: null })}
            onclick={onRouteClick({ kind: 'demos', demo: null })}><Icon name="play" />{says.button}</a>
          <a bind:this={guideButton} class="lb-btn lb-btn-lg" href={routeHref({ kind: 'guide', page: 'start', card: null })} aria-haspopup="dialog"
            onclick={onRouteClick({ kind: 'guide', page: 'start', card: null })}><Icon name="compass" />Getting started</a>
        </div>
        {#if other !== undefined}<p class="other">{other.says} <a href={other.href}>{other.link}</a></p>{/if}
        {#if recent.length > 0}
          <section class="recent" aria-labelledby="recent-title">
            <h2 id="recent-title">Recent scenes in this browser</h2>
            <ul>
              {#each recent as entry (entry.scene)}
                <li><a class="return-link" href={recentHref(entry)}><b>{entry.label ?? entry.scene}</b><Icon name="arrow" size={16} /></a></li>
              {/each}
            </ul>
          </section>
        {/if}
        <ul class="facts">
          {#each FACTS as fact (fact)}<li><Icon name="ok" size={15} />{fact}</li>{/each}
        </ul>
      </div>
      <div class="show">
        <Carousel items={slides} label="Leitbild highlights" itemTitle={slide => slide.title} slide={heroSlide} {credit}
          variant="hero" observeVisibility onindexchange={index => { current = index; if (!shown.has(index)) shown = new Set([...shown, index]) }} />
      </div>
    </div>
  </section>
</main>

<footer class="foot">
  <span><Wordmark size="inline" /> · v{version}</span>
  <a href={LICENCE_LINK.href}>{LICENCE_LINK.label}</a>
  <a href={CREDIT_LINK.href}>Data credits</a>
  <a href="/wiki">Wiki</a>
  <span class="foot-note">{FOOTER_NOTE}</span>
</footer>

<Modal bind:open={menuOpen} title="Menu" width="420px" class="menu-sheet">
  <ul class="menu-list">
    <li><a href={routeHref({ kind: 'guide', page: 'start', card: null })} onclick={fromMenu({ kind: 'guide', page: 'start', card: null })}><Icon name="compass" />Getting started</a></li>
    <li><a href={routeHref({ kind: 'demos', demo: null })} onclick={fromMenu({ kind: 'demos', demo: null })}><Icon name="demos" />{says.list}</a></li>
    <li><a href="/wiki"><Icon name="book" />Wiki</a></li>
    <li><a href={routeHref({ kind: 'guide', page: 'ask', card: null })} onclick={fromMenu({ kind: 'guide', page: 'ask', card: null })}><Icon name="ai" />Ask the Leitbild Assistant</a></li>
  </ul>
</Modal>

{#if DemosModal}
  <DemosModal bind:open={demosOpen} demo={route.kind === 'demos' ? route.demo : null} view={route.kind === 'scenes' ? 'scenes' : 'demos'}
    onclose={onModalClose} fallbackFocus={() => tryButton}
    ondemochange={(key: string) => { if (isDemosModalRoute(route)) modalUrl.replace({ kind: 'demos', demo: key }) }}
    onviewchange={(next: ModalRoute) => { if (isDemosModalRoute(route)) modalUrl.replace(next) }} />
{/if}
{#if GuideModal}
  <GuideModal bind:open={guideOpen} page={route.kind === 'guide' ? route.page : 'start'} card={route.kind === 'guide' ? route.card : null}
    onpagechange={(page: string) => { if (route.kind === 'guide') modalUrl.replace({ kind: 'guide', page, card: null }) }}
    ontrydemo={front === 'new' ? undefined : (demo: string | null) => {
      const next: ModalRoute = { kind: 'demos', demo }
      modalUrl.replace(next)
      route = next
    }}
    onclose={onModalClose} fallbackFocus={() => guideButton} />
{/if}

<style>
  /* Top bar (56 px; VISUAL-SPEC §3.2). */
  .bar { position: sticky; top: 0; z-index: 40; display: flex; align-items: center; gap: var(--lb-s3); height: var(--lb-topbar-h);
    padding: 0 var(--lb-gutter); border-bottom: 1px solid #0d150f; background: var(--lb-brand-900); color: var(--lb-on-dark); }
  .nav { display: flex; align-items: center; gap: 2px; margin-left: auto; }
  .wide { display: flex; align-items: center; gap: 2px; }
  .nav-link { display: inline-flex; align-items: center; gap: .45rem; min-height: 40px; padding: 0 .75rem; border: 0; border-radius: var(--lb-r-sm);
    background: transparent; color: var(--lb-on-dark); font-size: .875rem; font-weight: 550; text-decoration: none; white-space: nowrap; cursor: pointer; }
  .nav-link:hover { background: rgba(255, 255, 255, .08); border-color: transparent; }
  .nav-link:focus-visible { outline: 2px solid var(--lb-focus-on-dark); outline-offset: 2px; }
  .nav-link :global(svg) { color: var(--lb-on-dark-2); }
  .nav-link.ask { min-height: 36px; margin-left: 6px; padding: 0 .8rem; border: 1px solid #3f6249; background: #2b4a35; color: #fff; }
  .nav-link.ask :global(svg) { color: #fff; }
  .nav-link.ask:hover { background: #355b41; }
  .menu { display: none; }
  .bar :global(.wordmark:focus-visible) { outline-color: var(--lb-focus-on-dark); }

  /* Hero (plan v2 §3: text column top-aligned, fits 900 px at 1440×900). */
  main.landing { width: auto; margin: 0; padding: 0; }
  main.landing:focus { outline: none; }
  .hero { position: relative; isolation: isolate; padding: clamp(20px, 3.5vh, 36px) var(--lb-gutter) 24px; }
  .hero::before { content: ""; position: absolute; inset: 0 0 auto; z-index: -1; height: 560px;
    background: radial-gradient(circle at 1px 1px, rgba(22, 35, 26, .07) 1px, transparent 0) 0 0 / 22px 22px, linear-gradient(180deg, var(--lb-canvas-deep), var(--lb-canvas));
    -webkit-mask-image: linear-gradient(180deg, #000 60%, transparent); mask-image: linear-gradient(180deg, #000 60%, transparent); }
  .hero-grid { display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: clamp(28px, 4vw, 56px); align-items: start;
    max-width: var(--lb-max); margin: 0 auto; }
  .copy { display: grid; gap: var(--lb-s5); align-content: start; padding-top: 56px; }
  .titles { display: grid; gap: 10px; }
  h1 { margin: 0; color: var(--lb-brand-900); font-size: var(--lb-fs-display); line-height: 1; }
  .tagline { margin: 0; color: var(--lb-ink-2); font-size: clamp(1.125rem, 1rem + .45vw, 1.3rem); line-height: 1.35; font-weight: 500; letter-spacing: -.012em; text-wrap: balance; }
  .tagline strong { color: var(--lb-ink); font-weight: 650; }
  .plain { margin: 0; color: var(--lb-ink-2); font-size: 1rem; line-height: 1.6; text-wrap: pretty; }
  .ctas { display: flex; flex-wrap: wrap; gap: var(--lb-s3); }
  .other { margin: 0; color: var(--lb-ink-2); font-size: var(--lb-fs-small); }
  .recent { display: grid; gap: 8px; }
  .recent h2 { margin: 0; color: var(--lb-ink-2); font-size: var(--lb-fs-small); font-weight: 650; }
  .recent ul { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .return-link { display: inline-flex; align-items: center; gap: .45rem; min-height: 44px; padding: 0 14px; border: 1px solid var(--lb-line);
    border-radius: var(--lb-r-lg); background: rgba(255, 255, 255, .75); color: var(--lb-ink); font-size: .9rem; text-decoration: none; }
  .return-link:hover { border-color: var(--lb-line-strong); background: #fff; }
  .return-link:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: 2px; }
  .return-link b { font-weight: 650; }
  .return-link :global(svg) { color: var(--lb-ink-3); }
  .facts { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 0; padding: 0; list-style: none; color: var(--lb-ink-3); font-size: var(--lb-fs-small); }
  .facts li { display: inline-flex; align-items: center; gap: 6px; }
  .facts :global(svg) { color: var(--lb-ok); }
  .show { min-width: 0; }

  /* Hero slides: image on --lb-surface-2, a solid caption band. */
  .slide-media { position: relative; aspect-ratio: 16 / 10; overflow: hidden; border-bottom: 1px solid var(--lb-line); background: var(--lb-surface-2); }
  .slide-media img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center top; }
  .caption { display: grid; gap: 4px; align-content: start; min-height: 124px; padding: 16px max(20px, var(--car-controls-reserve)) 18px 20px; }
  .caption .lb-eyebrow { color: var(--lb-accent); }
  .caption h2 { margin: 0; font-size: 1.125rem; line-height: 1.3; font-weight: 700; letter-spacing: -.01em; }
  .caption p { margin: 0; max-width: 62ch; color: var(--lb-ink-2); font-size: .9375rem; line-height: 1.5; }
  .caption .lb-text-link { justify-self: start; margin-top: 4px; }

  /* Footer: outside <main>, one quiet line. */
  .foot { display: flex; flex-wrap: wrap; gap: 8px 20px; max-width: calc(var(--lb-max) + 2 * var(--lb-gutter)); margin: 0 auto; padding: 12px var(--lb-gutter) 28px;
    color: var(--lb-ink-3); font-size: var(--lb-fs-micro); }
  .foot a { color: inherit; }
  .foot a:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: 2px; }
  .foot-note { margin-left: auto; }

  /* Menu sheet (phones). */
  .menu-list { display: grid; gap: 2px; margin: 0; padding: 8px; list-style: none; }
  .menu-list a { display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 0 12px; border-radius: var(--lb-r-md);
    color: var(--lb-ink); font-size: 1rem; font-weight: 600; text-decoration: none; }
  .menu-list a:hover { background: var(--lb-surface-2); }
  .menu-list a:focus-visible { outline: 2px solid var(--lb-focus); outline-offset: -2px; }
  .menu-list :global(svg) { color: var(--lb-ink-3); }

  @media (max-width: 1180px) {
    .hero-grid { grid-template-columns: minmax(300px, 356px) minmax(0, 1fr); gap: 28px; }
    .copy { padding-top: 24px; }
    .ctas { gap: 8px; }
    .ctas .lb-btn-lg { padding: 0 1rem; font-size: .9375rem; }
  }
  @media (max-width: 1023px) {
    .wiki-label { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
  @media (max-width: 900px) {
    .hero-grid { grid-template-columns: minmax(0, 1fr); }
    .copy { gap: 18px; padding-top: 0; }
  }
  @media (max-width: 700px) {
    .bar { --lb-topbar-h: 52px; gap: 8px; }
    .caption { min-height: 0; padding: 14px 16px 6px; }
    .caption h2 { font-size: 1.0625rem; }
    .caption p { font-size: .875rem; }
    .foot-note { margin-left: 0; }
  }
  @media (max-width: 639px) {
    .wide, .nav-link.ask { display: none; }
    .menu { display: inline-flex; }
    .ctas .lb-btn { flex: 1 1 auto; }
  }
  @media (pointer: coarse) {
    .nav-link { min-height: 44px; }
    .foot a, .caption .lb-text-link { display: inline-flex; align-items: center; min-height: 44px; }
  }
</style>
