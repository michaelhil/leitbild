<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import type { Site } from './deliver.ts'
  import type { Said } from './seen.ts'

  /** A site that receives loads: whether it takes in, who is there and who comes, and the button that opens or closes it. */
  const { site, said, given }: { site: Site; said: Said; given: PanelGiven } = $props()
  const action = $derived(site.open ? 'close for arrivals' : 'open for arrivals'), received = $derived(said.carried(site.is.received)), labels = (units: Site['comes']): string => units.map(({ label }) => label).join(', ')
</script>

<p><span class:closed={!site.open}>{site.open ? 'Takes in' : 'Takes nobody in now'}</span>{#if typeof site.is.slots === 'number'}, {site.is.slots} at once{/if}{#if site.there.length > 0}; there: {labels(site.there)}{/if}{#if site.comes.length > 0}; on the way: {labels(site.comes)}{/if}{#if received}; received: {received}{/if}</p>
{#if given.may(site.name, action)}<button type="button" onclick={() => { void given.request(site.name, action) }}>{site.open ? 'Close for arrivals' : 'Open for arrivals'}{#if site.open && site.comes.length > 0} ({labels(site.comes)} on the way){/if}</button>{/if}

<style>p { margin: 0; overflow-wrap: anywhere; } .closed { color: var(--wrong); font-weight: 600; } button { min-height: 32px; justify-self: start; }</style>
