<script lang="ts">
  import { X } from 'lucide-svelte'
  import { openComponentWindow } from '../../../ui/component-window.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { valueOf } from '../../../engines/lead-plant/laws/plant/values.ts'

  // What this plant is, for a person who knows a water-cooled one: what is missing here on purpose and why, and what
  // the model does not calculate. The wiki holds the whole (world/plugins/lfr-1).
  const { label, close }: { readonly label: string; readonly close: () => void } = $props()

  const wiki = `/wiki?${new URLSearchParams({ path: 'world/plugins/lfr-1/index.md' })}`
  const celsius = (name: 'leadFreezingC' | 'coreOutletC' | 'coldLeadAlarmC' | 'hotStandbyAlarmC'): string => `${Math.round(valueOf(name))} °C`
  const special: ReadonlyArray<readonly [string, string]> = [
    // The steel's own limit is a published one, for the temperature at which lead leaves the core at full power.
    [`Lead freezes at ${celsius('leadFreezingC')}.`, `The steel stands about ${celsius('coreOutletC')} for long, as at full power, and suffers above it. After a trip the unit warns well before either: below ${celsius('coldLeadAlarmC')} and above ${celsius('hotStandbyAlarmC')}. The lead must stay between these two, for days.`],
    ['Feedwater must be hotter than freezing lead.', 'That is why the last heater, with live steam, brings it to 340 °C.'],
    ['Losing the turbine does not stop the reactor.', 'It runs back to half power, and the steam goes to the condenser.'],
  ]
  const notNeeded: ReadonlyArray<readonly [string, string]> = [
    ['No pressurizer and no reactor pressure.', 'Lead boils only at about 1,750 °C, so nothing has to press on it to keep it liquid.'],
    ['No emergency water for the core.', 'The core, the pumps and the steam generators stand in one pool of 1,330 t of lead. No pipe can empty it.'],
    ['No boron.', 'Rods alone hold and stop the reactor: one bank falls, the other is pushed by springs.'],
    ['No water level in the steam generators.', 'Water goes in at one end of each tube and leaves the other end as dry steam.'],
    ['No pumps for the last cooling.', 'Outside air flows past the vessel by its own warmth. It takes about 0.65 MW, enough some time after a trip.'],
  ]
  const notModelled: ReadonlyArray<string> = [
    'A start from cold: the lead is never let freeze, and a start begins with lead at 400 °C.',
    'A whole pool that freezes. The unit stops at 327 °C and names the place.',
    'Refuelling, release and dose, and wear of the steel over years.',
    'The other five units of a site.',
  ]

  const words: ReadonlyArray<readonly [string, string]> = [
    ['HI and LO', 'say that a reading is above or below a limit. ALM beside them: the limit has an alarm.'],
    ['Hottest over mean', 'is how much hotter the lead leaves the hottest fuel assembly than all of them together. It grows when something blocks one assembly.'],
    ['Start-up rate', 'is how many powers of ten the neutrons rise in a minute, DPM for short: at 0.3 it takes the neutrons a little over three minutes to become ten times as many.'],
    ['Low-range count', 'is a counter for very few neutrons. It stops at a million a second; the wide range shows them from the source to full power.'],
    ['Foldout', 'in a procedure holds for every step from the one it names.'],
    ['First cause', 'is the reason that tripped the reactor first. The others only followed.'],
  ]

  // The drawing has no control room, so no part of it leads there: all three stand here together.
  const buildings: ReadonlyArray<readonly [component: string, name: string, what: string]> = [
    ['lead-plant-reactor-building', 'Reactor building', 'the reactor, its steam generators, the air stack, and both buses with their batteries'],
    ['lead-plant-turbine-hall', 'Turbine hall', 'turbine, condenser, feedwater tank, pumps and heaters of three units'],
    ['lead-plant-control-building', 'Control building', 'the control room for all six units of the site'],
  ]

  let dialog = $state<HTMLElement | null>(null)
  const keydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    close()
  }
  runOnMount(() => { dialog?.focus() })
</script>

<div class="process-transient-backdrop" role="presentation" onmousedown={close}>
  <div bind:this={dialog} class="process-transient-modal" role="dialog" aria-modal="true" aria-label="About {label}" tabindex="-1" onmousedown={event => event.stopPropagation()} onkeydown={keydown}>
    <header class="process-transient-header">
      <div>
        <strong>About {label}</strong>
        <span>A made-up plant of our own, cooled by liquid lead: 140 MW of heat, 57.8 MW at the generator, 55 MW of it to the grid. It is not a real plant, and its limits are our own choice.</span>
      </div>
      <button type="button" aria-label="Close the page about the plant" title="Close" onclick={close}><X size={18} aria-hidden="true" /></button>
    </header>
    <div class="process-transient-list about">
      <h3>What is special</h3>
      <ul>{#each special as [what, why] (what)}<li><strong>{what}</strong> {why}</li>{/each}</ul>
      <h3>Its buildings in 3D</h3>
      <ul>{#each buildings as [component, name, what] (component)}<li><button type="button" class="building" onclick={() => openComponentWindow({ component, name })}>{name}</button>: {what}</li>{/each}</ul>
      <h3>What a water-cooled plant has and this one does not need</h3>
      <ul>{#each notNeeded as [what, why] (what)}<li><strong>{what}</strong> {why}</li>{/each}</ul>
      <h3>Words on the screen</h3>
      <ul>{#each words as [word, what] (word)}<li><strong>{word}</strong> {what}</li>{/each}</ul>
      <h3>What the model does not calculate yet, or never will</h3>
      <ul>{#each notModelled as what (what)}<li>{what}</li>{/each}</ul>
      <p><a href={wiki} target="_blank" rel="noopener">The whole description, with every number and its source</a></p>
    </div>
  </div>
</div>

<style>
  .about { font-size: 13px; line-height: 1.45; }
  h3 { margin: 8px 0 4px; font-size: 13px; }
  ul { margin: 0 0 8px; padding-left: 18px; }
  li { margin: 4px 0; }
  p { margin: 8px 0; }
  a { color: var(--accent); }
  .building { padding: 0; border: 0; background: none; color: var(--accent); font: inherit; text-decoration: underline; cursor: pointer; }
</style>
