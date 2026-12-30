<script lang="ts">
  import { dayInWords, type Medium } from './seen.ts'

  /** One picture, film or sound of a report. Nothing of it is fetched before somebody presses for it. Then the browser gets it from those who
   *  have it, and it goes by no server of this site and is kept on none. */
  const { medium, label, changed }: { medium: Medium; label: string; /** When its source changed it last, where it says so. */ changed: string | undefined } = $props()
  // Each time the feed is read the report is a new one: what is the same goes on.
  const url = $derived(medium.url), format = $derived(medium.format), what = $derived(medium.what), host = $derived(new URL(medium.url).hostname)
  let isWanted = $state(false), why = $state(''), film = $state<HTMLVideoElement>()
  const fails = (): void => { why = `The ${what} cannot be shown: ${host} does not give it now, or not to other pages.` }

  $effect(() => {
    const element = film, from = url
    if (element === undefined || format !== 'hls') return undefined
    let isOver = false, ends = (): void => undefined
    // Some browsers say that they play such a film by themselves and do not. The library is asked first.
    void import('hls.js').then(({ default: Hls }) => {
      if (isOver) return
      if (!Hls.isSupported()) {
        if (element.canPlayType('application/vnd.apple.mpegurl') === '') why = 'This browser cannot play a film as it runs.'
        else element.src = from
        return
      }
      const plays = new Hls({ maxBufferLength: 20, maxMaxBufferLength: 30, backBufferLength: 0 })
      ends = () => plays.destroy()
      plays.on(Hls.Events.ERROR, (_, { fatal }) => { if (fatal) { fails(); plays.destroy() } })
      plays.loadSource(from)
      plays.attachMedia(element)
    }).catch(() => { if (!isOver) why = 'What plays the film could not be loaded. Try it again.' })
    return () => { isOver = true; ends(); element.removeAttribute('src'); element.load() }
  })
</script>

<section aria-label={what}>
  {#if !medium.isThere}<p class="quiet">Its source says that the {what} is not there now.</p>{/if}
  {#if !isWanted}
    <p><button type="button" onclick={() => { isWanted = true; why = '' }}>Show the {what}</button> <span class="quiet">Your browser then gets it from {host}.</span></p>
  {:else}
    {#if format === 'image'}{#key changed}<img src={url} alt={`${label}, as its source gave it`} referrerpolicy="no-referrer" onload={() => { why = '' }} onerror={fails} />{/key}
    {:else if format === 'youtube'}<iframe title={`${label}, a film`} src={url} sandbox="allow-scripts allow-same-origin allow-presentation" allow="fullscreen; encrypted-media" referrerpolicy="strict-origin-when-cross-origin"></iframe>
    {:else if format === 'audio'}<audio controls preload="none" src={url} onerror={fails}></audio>
    {:else}
      <!-- Those who give the film give no words for it. Where the film brings its own, the browser offers them. -->
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={film} controls playsinline preload="none" src={format === 'video' ? url : undefined} onerror={format === 'video' ? fails : undefined}></video>
    {/if}
    {#if why !== ''}<p role="alert">{why}</p>{/if}
    <p><button type="button" onclick={() => { isWanted = false }}>Put it away</button> <a href={medium.link} target="_blank" rel="noopener noreferrer">In a tab of its own</a></p>
    {#if changed !== undefined}<p class="quiet">Its source changed it {dayInWords(changed)}. What is there now may look otherwise.</p>{/if}
  {/if}
</section>

<style>
  section { display: grid; gap: 6px; min-width: 0; } img, video, audio, iframe { display: block; width: 100%; border: 0; } video, iframe { aspect-ratio: 16 / 9; background: #000; } a { color: var(--accent); }
</style>
