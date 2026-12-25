<script lang="ts">
  import type { Snippet } from 'svelte'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import type { RideLayout } from './dispatch-layout.ts'
  import { dispatchWords } from './dispatch-words.ts'
  import { createLargePicture } from './large-picture.svelte.ts'
  import { placesMessage, restMessage, RIDE_ORIGIN, RIDE_PAGE, RIDE_PATIENCE_MS, rideWordOf, typesIn, type RideLink, type RideWord } from './ride-along.ts'

  /**
   * The one frame of Synergon's landscape page beside the map, for every ride
   * of this panel. Made at the first ride and kept: between rides it is out of
   * sight and the page rests, so the next one finds the place still built.
   * Nothing that depends on who is ridden may enclose it, and it is never moved
   * in the document: either would load the page again.
   */
  interface Props {
    /** Where it lies; null while nobody rides. */
    readonly layout: RideLayout | null
    /** Whose ride it is, for a screen reader. */
    readonly label: string
    /** The head of the ride that is on, above the picture. */
    readonly header: Snippet<[RideLink]>
    /** The sets of the special places the scene shows, where it names any. */
    readonly placeSets: ReadonlyArray<string> | undefined
  }
  const props: Props = $props()

  let frame = $state<HTMLIFrameElement | null>(null)
  let section = $state<HTMLElement | null>(null)
  let made = $state(false)
  /** Counts the page's words that it listens: after each it is told everything, so a page that loaded again goes on. */
  let ready = $state(0)
  let late = $state(false)
  const shown = $derived(props.layout !== null)
  /** Out of sight it keeps its last place and size: the page draws at the size of its window. */
  let last: RideLayout | null = null
  const place = $derived.by(() => {
    last = props.layout ?? last
    return last
  })

  /** Its keys work at once, unless somebody is writing. */
  const focus = (): void => { if (shown && !typesIn(document.activeElement)) frame?.focus() }
  const picture = createLargePicture(() => section, focus)
  const tell = (message: object): void => { frame?.contentWindow?.postMessage(message, RIDE_ORIGIN) }
  /** As one text, which stays the same however often the desk reads its situation anew: the page is told once each time it listens. */
  const placeSets = $derived(props.placeSets?.join(' '))
  $effect(() => { if (ready > 0 && placeSets !== undefined) tell(placesMessage(placeSets.split(' '))) })
  const listeners = new Set<(word: RideWord) => void>()
  const link: RideLink = {
    get ready() { return ready },
    picture,
    tell,
    focus,
    heard: listener => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }

  runOnMount(() => {
    const hear = (event: MessageEvent): void => {
      const word = rideWordOf(event, frame?.contentWindow)
      if (word === null) return
      if (word.type === 'ready') {
        ready += 1
        focus()
      } else for (const listener of listeners) listener(word)
    }
    window.addEventListener('message', hear)
    return () => { window.removeEventListener('message', hear) }
  })

  $effect(() => {
    if (!shown) return
    made = true
    late = false
    const patience = window.setTimeout(() => { late = true }, RIDE_PATIENCE_MS)
    return () => {
      window.clearTimeout(patience)
      void picture.leave()
      frame?.blur()
      if (ready > 0) tell(restMessage)
      // A page that never answered is let go, so that closing and opening tries again.
      else if (late) made = false
    }
  })
</script>

{#if made && place !== null}
  <section
    bind:this={section}
    class="ride"
    class:away={!shown}
    inert={!shown}
    aria-label={props.label}
    style:left={`${place.leftPx}px`}
    style:top={`${place.topPx}px`}
    style:width={`${place.widthPx}px`}
    style:height={`${place.heightPx}px`}
  >
    {@render props.header(link)}
    <div class="view">
      <iframe bind:this={frame} src={RIDE_PAGE} title={props.label} referrerpolicy="no-referrer"></iframe>
      {#if ready === 0}<p class="opening" role="status">{late ? dispatchWords.rideUnavailable : dispatchWords.rideOpening}</p>{/if}
    </div>
  </section>
{/if}

<style>
  /* Its place and size come from dispatch-layout.ts. */
  .ride {
    position: absolute;
    z-index: 15;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--panel);
    color: var(--text);
    box-shadow: 0 10px 30px rgba(16, 24, 40, .22);
    pointer-events: auto;
  }
  .ride:fullscreen { border: 0; border-radius: 0; }
  /* Not `display: none`: the page would have no size to draw at. */
  .away { visibility: hidden; }
  .view { flex: 1 1 auto; min-height: 0; position: relative; }
  iframe { display: block; width: 100%; height: 100%; border: 0; }
  .opening { position: absolute; inset: 0; display: grid; place-items: center; margin: 0; padding: 16px; background: var(--panel); color: var(--muted); font-size: 13px; text-align: center; }
</style>
