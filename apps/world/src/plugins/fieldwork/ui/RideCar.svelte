<script lang="ts">
  import { X } from 'lucide-svelte'
  import type { MarksMoved } from '../../../core/plugins/moving-marks.ts'
  import type { OperationalObject } from '../../../core/model/index.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { dispatchWords, markRideWords } from './dispatch-words.ts'
  import { carRideMessage, isPerson, markOf, type RideLink } from './ride-along.ts'

  /** The head of the ride behind one car of the background traffic, or behind somebody on foot, over the panel's frame (RideFrame.svelte). Nobody commands them. Mounted anew for another. */
  interface Props {
    readonly markId: string
    readonly marks: MarksMoved
    /** The units that drive about it, which the page shows as well. */
    readonly units: ReadonlyArray<OperationalObject>
    readonly modelOf: (unitId: string) => string | undefined
    readonly link: RideLink
    readonly close: () => void
  }
  const props: Props = $props()

  const picture = $derived(props.link.picture)
  const words = $derived(markRideWords(isPerson(props.markId)))
  const label = $derived(props.marks.labels[props.markId] ?? words.name)
  const gone = $derived(markOf(props.marks, props.markId) === undefined)

  // The page that is there already takes the keys at once; one that still loads does when it listens.
  runOnMount(() => { props.link.focus() })

  // Once it is gone nothing more is told: the page keeps the picture where the car was last.
  $effect(() => {
    if (props.link.ready === 0) return
    const message = carRideMessage(props.markId, props.marks, props.units, props.modelOf)
    if (message !== null) props.link.tell(message)
  })
</script>

<header>
  <h2>{label} · {words.along}</h2>
  <button type="button" class="command" onclick={picture.toggle}>{picture.large ? dispatchWords.smallPicture : dispatchWords.largePicture}</button>
  <button type="button" class="close" title={dispatchWords.rideClose} aria-label={dispatchWords.rideClose} onclick={props.close}><X size={17} aria-hidden="true" /></button>
</header>
<p class="says" role="status">{picture.refused ?? (gone ? words.gone : words.says)}</p>

<style>
  header { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 0 0 10px; }
  h2 { flex: 1; min-width: 0; margin: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 13px; font-weight: 650; }
  button { flex: none; display: inline-grid; place-items: center; min-width: 44px; min-height: 44px; border: 0; background: transparent; color: inherit; cursor: pointer; touch-action: manipulation; }
  .close { padding: 0; }
  .command { padding: 0 8px; color: var(--accent); font: inherit; font-size: 13px; font-weight: 650; white-space: nowrap; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: -3px; }
  .says { flex: none; margin: 0; padding: 0 10px 6px; color: var(--muted); font-size: 12px; }
</style>
