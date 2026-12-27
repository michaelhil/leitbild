<script lang="ts">
  import { type Answer, type Data, type Definition, type Named, isIn } from '@leitbild/scenario'
  import type { Component } from 'svelte'
  import { type InSession, type Watch, saidBy } from '../client.ts'
  import type { Held } from '../held.ts'
  import { dataOf, followed, inWords, specOf, visualOf } from '../visuals.ts'
  import ActionForm from './ActionForm.svelte'
  import { type Requestable, requestable } from './shown.ts'

  /** One component: what it means, its data as its visual `text` says, the panel its visual `panel` names, and what may be requested of it. */
  const { held, definition, session, watches }: { readonly held: Held; readonly definition: Definition | undefined; readonly session: InSession; readonly watches: readonly Watch[] } = $props()
  const panels = import.meta.glob<Component<{ visual: Named<Data>; follows: Named<Data>; definition: Definition; request: typeof request }>>('./panels/*.svelte', { eager: true, import: 'default' })

  const rows = $derived(Object.entries((visualOf(definition, 'text')?.shows ?? {}) as Named<string>))
  const visual = $derived(visualOf(definition, 'panel')), Panel = $derived(visual === undefined ? undefined : panels[`./panels/${String(visual.code)}.svelte`])
  let may = $state.raw<readonly Requestable[]>([]), said = $state.raw<Answer>()
  // What may be requested depends on the roles that are taken, so it is looked at anew when they change.
  $effect(() => {
    const name = held.name, looks = watches.filter(watch => watch.components.has(name)).map(watch => watch.from)
    let old = false
    void Promise.all(looks.map(async from => ({ from, answer: await session.look(from, { component: name }) }))).then(all => {
      if (!old) may = requestable(all.flatMap(({ from, answer }) => (answer.done && answer.seen !== undefined && 'may be requested' in answer.seen ? [{ from, seen: answer.seen }] : [])))
    })
    return () => { old = true }
  })
  const request = async (action: string, sent?: Named<Data>): Promise<void> => {
    const from = may.find(each => each.action === action)?.from
    if (from !== undefined) said = await session.request(from, held.name, action, sent)
  }
  // The panel stands where its action may be requested from a role inside the component, as a bridge is.
  const steers = $derived(may.some(each => each.action === visual?.action && isIn(each.from, held.name)))
</script>

<section aria-label={held.name}>
  <h2>{held.name}</h2>
  {#if definition !== undefined}<p class="quiet">{definition.means}</p>{/if}
  {#if rows.length > 0}
    <dl>{#each rows as [name, of] (name)}<div><dt title={specOf(definition, of)?.means}>{name}</dt><dd>{inWords(dataOf(held, of), specOf(definition, of)?.unit)}</dd></div>{/each}</dl>
  {/if}
  {#if steers && Panel !== undefined && visual !== undefined && definition !== undefined}<Panel {visual} {definition} {request} follows={followed(visual, held)} />{/if}
  <div class="actions">
    {#each may.filter(each => Panel === undefined || each.action !== visual?.action) as { action } (action)}<ActionForm {action} spec={definition?.actions?.[action]} {request} />{/each}
  </div>
  {#if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}{said.done && said.tells !== undefined ? ` ${JSON.stringify(said.tells)}` : ''}</p>{/if}
</section>

<style>
  section, dl { display: grid; gap: 8px; } h2 { font-size: 16px; }
  dl { gap: 2px; } dl div { display: flex; justify-content: space-between; gap: 12px; } dt { color: var(--quiet); } dd { font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; } p { overflow-wrap: anywhere; }
</style>
