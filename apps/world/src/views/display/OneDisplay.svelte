<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { type Client, type Screen, asSentence } from '@leitbild/view'
  import { untrack } from 'svelte'
  import { type Alone, type At, openAlone, saysHow } from '../alone.ts'
  import { calledIn, partsOf } from '../scenario/shown.ts'
  import Drawing from './Drawing.svelte'
  import { type LooksAt, opensEarlier } from './earlier.ts'
  import { fitted } from './fitted.ts'
  import { ranOf } from './messages.ts'
  import { ONE_DISPLAY } from './one-display.ts'
  import { type Drawn, changesOf, nothingBefore, readingsOf, saysWay, shownBy, standsIn, valuesOf, wayNow } from './readings.ts'
  import Values from './Values.svelte'

  /** One display, as large as its frame, and nothing around it. */
  const { client, at, screen }: { readonly client: Client; readonly at: At; readonly screen: Screen | undefined } = $props()
  let now = $state.raw<Alone>(), read = $state(0)
  const before = nothingBefore()
  $effect(() => { const { close } = openAlone(client, at, ONE_DISPLAY, said => { now = said }); return close })
  const its = $derived(now === undefined || 'why' in now ? undefined : now), held = $derived(its?.held)
  const drawn = $derived(its?.definition?.properties?.drawing?.is as unknown as Drawn | undefined), values = $derived(valuesOf(its?.definition)), rows = $derived(values.rows)
  const readings = $derived((void read, its === undefined || held === undefined ? [] : readingsOf(drawn, rows, shownBy(held), its.all, its.time, before, its.date)))
  const ran = $derived((void readings, drawn === undefined || its === undefined ? undefined : ranOf(drawn, before, its.time)))
  const earlier = opensEarlier(before, () => { read += 1 }), looksAt: LooksAt = (component, since) => client.session(at.session ?? '').look(at.role ?? '', { component, ...(since === undefined ? {} : { since }) })
  $effect(() => { const { time, all } = its ?? {}, display = held; if (time !== undefined && all !== undefined && display !== undefined) untrack(() => earlier(time, looksAt, drawn, rows, shownBy(display), all)) })
  const changes = changesOf(), way = $derived(its === undefined || held === undefined ? undefined : wayNow(values, shownBy(held), its.all)), since = $derived(changes(way, its?.time ?? 0)), written = $derived(way?.values ?? values.ways.at(-1)?.values ?? rows)
  /** The engine of what it shows stands: its numbers are of then. A screen has no word for that, so it is said here on a screen too. */
  const stands = $derived(its === undefined || held === undefined ? undefined : standsIn(shownBy(held), its.all)), engine = $derived(its?.all.get(stands?.engine ?? ''))
  // After the page has it: an effect runs once it is drawn.
  $effect(() => saysHow(screen, now, true))
</script>

<main aria-label={held === undefined ? undefined : String(held.parameters?.label ?? held.name)}>
  {#if now !== undefined && 'why' in now}<p role="alert">{now.why}</p>
  {:else if its !== undefined}
    {#if its.old && screen === undefined}<p role="status">Old: this is what was so at {timeInWords(its.time, its.date)}. Nothing newer is told.</p>{/if}
    {#if stands !== undefined}<p role="status">{engine === undefined ? stands.engine : calledIn(engine, its.definitions.get(engine.of ?? ''))} stands since {timeInWords(stands.time, its.date, its.time)}: {asSentence(stands.why)} What is shown is of then.</p>{/if}
    {#if way !== undefined}<p role="status">{saysWay(way, since, its.date, its.time)}</p>{/if}
    <div class:old={(its.old && screen === undefined) || stands !== undefined} class:both={drawn !== undefined && rows.length > 0}>
      {#if written.length > 0}<div class="numbers" use:fitted><Values rows={written} {readings} ran={before.ran} time={its.time} /></div>{/if}
      {#if drawn !== undefined && ran !== undefined}<Drawing {drawn} {readings} {ran} display={held?.of} still={screen !== undefined} opensWhole about={held === undefined ? '' : partsOf(held, shownBy(held), its.all, its.definitions).join('\n')} fills />{/if}
      {#if drawn === undefined && rows.length === 0}<p>This display shows nothing.</p>{/if}
    </div>
  {/if}
</main>

<style>
  main { position: fixed; inset: 0; display: flex; flex-direction: column; background: var(--container-background-color); color: var(--element-active-color); font: 14px/1.4 var(--font-family-main); }
  main > div { flex: 1; min-height: 0; overflow: auto; } p { margin: 0; padding: 8px 12px; }
  /* The numbers take what they need, but never so much that the drawing is no longer read: a long line of limits goes on below, and the type is smaller where the rows would pass the frame (fitted.ts). */
  .both { display: grid; grid-template: minmax(0, 1fr) / fit-content(30%) minmax(0, 1fr); gap: 16px; } .numbers { align-self: start; padding-left: 12px; } .old { opacity: 0.45; }
  @media (max-width: 700px) { .both { grid-template: auto minmax(240px, 1fr) / minmax(0, 1fr); } }
</style>
