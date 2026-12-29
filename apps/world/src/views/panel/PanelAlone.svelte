<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { untrack } from 'svelte'
  import type { Client, Screen } from '@leitbild/view'
  import { type Alone, type At, openAlone, saysHow } from '../alone.ts'
  import type { Reach } from '../panel.ts'
  import { panelOf } from '../scenario/found.ts'
  import PanelOf from '../scenario/PanelOf.svelte'
  import type { Panel } from '../scenario/shown.ts'
  import { ONE_PANEL, panelAlone, reachAlone } from './one-panel.ts'

  /** The panel of one component, as large as its frame, and nothing around it. */
  const { client, at, screen }: { readonly client: Client; readonly at: At; readonly screen: Screen | undefined } = $props()
  let now = $state.raw<Alone>(), drawn = $state(false), opened = $state.raw<ReadonlySet<string>>(new Set())
  $effect(() => { const { close } = openAlone(client, at, ONE_PANEL, said => { now = said }); return close })
  const its = $derived(now === undefined || 'why' in now ? undefined : now), found = $derived(its === undefined ? undefined : panelAlone(its))
  const why = $derived(now !== undefined && 'why' in now ? now.why : typeof found === 'string' ? found : undefined)
  const shown = $derived.by((): { readonly panel: Panel; readonly reach: Reach } | undefined => {
    if (its === undefined || found === undefined || typeof found === 'string') return undefined
    const reach: Reach = { ...reachAlone(client, at.session ?? '', its, found.all, screen !== undefined), isOpened: name => opened.has(name), opens: name => { opened = new Set([...opened, name]) } }
    // On a screen it is the screen that says that nothing new is told.
    return { panel: found.panel, reach: screen === undefined ? reach : { ...reach, broken: undefined } }
  })
  const code = $derived(shown === undefined ? undefined : String(shown.panel.visual.code ?? 'plain'))
  // The code of a panel is loaded when it is first shown: until then nothing stands there.
  $effect(() => { if (code !== undefined) void untrack(() => panelOf(shown!.panel.visual)?.() ?? Promise.resolve()).catch(() => undefined).then(() => { drawn = true }) })
  $effect(() => saysHow(screen, typeof found === 'string' ? { why: found, ended: false } : now, drawn))
</script>

<main>
  {#if why !== undefined}<p role="alert">{why}</p>
  {:else if shown !== undefined}
    {#if its?.old && screen === undefined}<p role="status">Old: this is what was so at {timeInWords(its.time, its.date)}. Nothing newer is told.</p>{/if}
    <PanelOf panel={shown.panel} reach={shown.reach} named={shown.panel.held.role !== undefined} hasRoomOf="page" />
  {/if}
</main>

<style>main { position: fixed; inset: 0; display: grid; align-content: start; gap: 12px; overflow: auto; padding: 14px 16px; background: var(--panel); color: var(--text); }</style>
