<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { untrack } from 'svelte'
  import type { PanelGiven } from '../../panel.ts'
  import { opensEarlier } from '../../display/earlier.ts'
  import { type FromDrawing, type ToDrawing, ranOf, saidBy } from '../../display/messages.ts'
  import { type Drawn, changesOf, nothingBefore, readingsOf, saysWay, shownBy, standsIn, valuesOf, wayNow } from '../../display/readings.ts'
  import Values from '../../display/Values.svelte'
  import { isOfTheWhole, partOfIn, partsOf } from '../shown.ts'

  /** A display: the values its definition says, and a page of its own in a frame that draws what the definition says. That page is sent what
   *  the look of this page tells, each time it tells. How something ran is held here: from before the display was opened as far as a log keeps it, and from then on as it is told. */
  const { held, follows, definition, definitions, all, time, date, broken, may, request, choose, looksAt, hasRoomOf }: PanelGiven = $props()
  const drawn = $derived(definition.properties?.drawing?.is as unknown as Drawn | undefined), values = $derived(valuesOf(definition)), rows = $derived(values.rows), shown = $derived(shownBy(held))
  let read = $state(0)
  const before = nothingBefore(), readings = $derived((void read, readingsOf(drawn, rows, shown, all, time, before, date)))
  const earlier = opensEarlier(before, () => { read += 1 }), changes = changesOf()
  /** Which of its lists is written now, and since when. */
  const way = $derived(wayNow(values, shown, all)), since = $derived(changes(way, time)), written = $derived(way?.values ?? values.ways.at(-1)?.values ?? rows)
  $effect(() => { const now = time; untrack(() => earlier(now, looksAt, drawn, rows, shown, all)) })
  const unit = $derived(partOfIn(all.get(shown) ?? held, all, definitions))
  /** The page in the frame is dressed as this one is. */
  const { theme } = document.documentElement.dataset
  let frame = $state<HTMLIFrameElement>(), ready = $state(false), height = $state(320), scrolls = $state(false)
  const send = (said: ToDrawing): void => frame?.contentWindow?.postMessage(said, location.origin)

  const hear = (event: MessageEvent): void => {
    const said = saidBy<FromDrawing>(event, frame?.contentWindow)
    if (said === undefined) return
    if ('ready' in said) ready = true
    else if ('height' in said) { height = said.height; scrolls = said.scrolls }
    else if (all.has(`${shown}/${said.pressed}`)) choose(`${shown}/${said.pressed}`)
  }
  /** On a page of its own all of it is seen, and in place of the map a whole plant, at a glance; "+" is one press away. */
  const whole = $derived(hasRoomOf === 'page' || (hasRoomOf === 'map' && isOfTheWhole(held, all, definitions)))
  /** The drawing of a part opens at that part. */
  const about = $derived(partsOf(held, shown, all, definitions).join('\n'))
  $effect(() => { if (ready) send({ whole, about }) })
  $effect(() => { if (ready && drawn !== undefined) send({ draw: $state.snapshot(drawn) as Drawn, ...(held.of === undefined ? {} : { display: held.of }) }) })
  $effect(() => {
    if (!ready || drawn === undefined) return
    send({ readings, ran: ranOf(drawn, before, time) })
  })
</script>

<svelte:window onmessage={hear} />
<header><h2>{unit}{unit === '' ? '' : ': '}{follows.label}</h2>{#if may(held.name, 'take out')}<button type="button" onclick={() => request(held.name, 'take out')}>Close</button>{/if}</header>
{#if broken !== undefined}<p role="status">Old: this is what was so at {timeInWords(time, date)}. Nothing newer is told.</p>{/if}
{#if way !== undefined}<p role="status">{saysWay(way, since, date, time)}</p>{/if}
<div class="around"><div class="both" class:old={broken !== undefined || standsIn(shown, all) !== undefined}>
  {#if written.length > 0}<Values rows={written} {readings} ran={before.ran} {time} />{/if}
  {#if drawn !== undefined}<iframe bind:this={frame} title={String(follows.label)} src="../display/{theme === undefined ? '' : `?theme=${theme}`}" class:scrolls style:height={`${height}px`}></iframe>{/if}
  {#if drawn === undefined && rows.length === 0}<p>This display shows nothing.</p>{/if}
</div></div>

<style>
  header { display: flex; gap: 12px; align-items: center; justify-content: space-between; } h2 { font-size: 16px; }
  .old { opacity: 0.45; } p { margin: 0; }
  .around { container-type: inline-size; } .both { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start; } iframe { flex: 1 1 520px; min-width: 0; border: 0; display: block; }
  /* Larger than its room it scrolls in its frame, whose edges stay in sight. */
  .scrolls { max-height: 75vh; }
  /* Where both do not stand side by side the drawing comes first, as beside the map on a laptop's page; on a phone the values do. */
  @container (min-width: 440px) and (max-width: 895px) { iframe { order: -1; } }
</style>
