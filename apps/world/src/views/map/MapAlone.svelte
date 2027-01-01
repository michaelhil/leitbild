<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import type { Client, Screen } from '@leitbild/view'
  import { type Alone, type At, openAlone, saysHow } from '../alone.ts'
  import type { MapGround } from '../scenario/ground.ts'
  import { NEAR, type ScenarioMap, createScenarioMap } from '../scenario/map.ts'
  import { opensAs } from '../scenario/opens.ts'
  import { definitionOf, onMap, opensAround, opensFrom, opensOver } from '../scenario/shown.ts'

  /** The map of a session as one role sees it, as large as its frame, and nothing around it. */
  const { client, at, screen, ground }: { readonly client: Client; readonly at: At; readonly screen: Screen | undefined; readonly ground: MapGround } = $props()
  let now = $state.raw<Alone>(), place = $state<HTMLElement>(), map = $state.raw<ScenarioMap>(), drawn = $state(false), wrong = $state<string>()
  const its = $derived(now === undefined || 'why' in now ? undefined : now)

  $effect(() => { const { close } = openAlone(client, at, { learns: true }, said => { now = said }); return close })
  $effect(() => {
    if (place === undefined) return
    const made = createScenarioMap({ element: place, style: ground.style, chosen: () => undefined, wrong: why => { wrong = why }, ...(screen === undefined ? { hasKeys: () => true } : {}) })
    made.whenDrawn(() => { drawn = true })
    map = made
    return () => { map = undefined; made.end() }
  })
  let opened = false
  $effect(() => {
    if (map === undefined || its === undefined) return
    const { all, definitions, held } = its, role = all.get(at.role ?? '')
    if (!opened) {
      const opens = (held === undefined ? undefined : opensOver(held, all, definitions, NEAR)) ?? (role === undefined ? undefined : opensFrom(role, definitionOf(role, definitions)) ?? opensAround(role.name, all))
      if (opens !== undefined) map.opensAt(opens)
      // A role that does not see itself: what it says is read elsewhere, and comes a moment later.
      else if (role === undefined && at.session !== undefined && at.role !== undefined) void opensAs(client, at.session, at.role, all).then(its => { if (its !== undefined) map?.opensAt(its) })
      opened = true
    }
    map.show(onMap(all, definitions, its.time), new Set())
  })
  $effect(() => saysHow(screen, now, drawn))
</script>

<main aria-label="Map">
  <div class="map" class:dark={ground.isDark} class:old={its?.old === true && screen === undefined} bind:this={place}></div>
  {#if now !== undefined && 'why' in now}<p role="alert">{now.why}</p>
  {:else if screen === undefined}
    {#if its?.old}<p role="status">Old: this is what was so at {timeInWords(its.time, its.date)}. Nothing newer is told.</p>
    {:else if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>
    {:else if ground.plain !== undefined}<p>{ground.plain}</p>{/if}
  {/if}
</main>

<style>
  main { position: fixed; inset: 0; } .map { position: absolute; inset: 0; background: var(--plain, #cfdfe8); } .old { opacity: 0.45; }
  p { position: absolute; left: 10px; bottom: 10px; max-width: calc(100% - 40px); padding: 4px 8px; border-radius: 4px; background: var(--panel); }
</style>
