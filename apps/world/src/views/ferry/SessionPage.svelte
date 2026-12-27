<script lang="ts">
  import type { Answer, Data, Definition, Named, SessionForm } from '@leitbild/scenario'
  import { type Client, type InSession, type Watch, mineIn, saidBy, seenIn } from '../client.ts'
  import { lineInWords, timeInWords } from '../visuals.ts'
  import ComponentCard from './ComponentCard.svelte'
  import { type FerryMap, createFerryMap } from './map.ts'
  import OwnSession from './OwnSession.svelte'
  import { type ToChange, linesOf, onMap, opensFrom, requestable, seenBy } from './shown.ts'

  /** One session: its map, its roles to take and to leave, a card for each component with a visual, and what was written down. */
  const { client, session, map: style, goes }: { readonly client: Client; readonly session: InSession; readonly map: string; readonly goes: (session?: string) => void } = $props()
  let roles = $state.raw<readonly { name: string; for: string }[]>([]), watches = $state.raw<readonly Watch[]>([]), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map())
  let said = $state.raw<Answer>(), wrong = $state<string>(), chosen = $state<string>(), told = $state(0), place = $state<HTMLElement>(), drawn = $state.raw<FerryMap>(), change = $state.raw<ToChange>(), about = $state.raw<SessionForm>()

  const all = $derived((void told, seenBy(watches))), lines = $derived((void told, linesOf(watches))), shown = $derived(onMap(all, definitions))
  const time = $derived((void told, Math.max(0, ...watches.map(watch => watch.time)))), top = $derived(all.get('/')?.session ?? about)
  const broken = $derived((void told, watches.find(watch => watch.is === 'broken'))), faults = $derived((void told, watches.flatMap(watch => watch.faults)))
  const card = $derived(all.get(chosen ?? '') ?? all.get(shown[0]?.name ?? '')), may = $derived((void told, card === undefined ? [] : requestable(watches, card.name)))

  const asked = new Set<string>()
  /** The definitions of what came: what it means and how it is shown stand there and not in a look. */
  const learn = (): void => {
    for (const { of } of seenBy(watches).values()) if (of !== undefined && !asked.has(of)) {
      asked.add(of)
      void client.definition(of).then(definition => { if (definition === undefined) asked.delete(of); else definitions = new Map(definitions).set(of, definition) })
    }
  }
  const watch = async (from: string): Promise<boolean> => {
    let own: Watch | undefined
    const answer = await session.watch(from, () => {
      // A role that is no longer this agent's: it was let go, it left, or the session has ended.
      if (own?.is === 'over') { const why = own.why; watches = watches.filter(each => each !== own); said = why === undefined ? said : { done: true, told: why } }
      told += 1
      learn()
    })
    if ('done' in answer) return false
    own = answer
    watches = [...watches.filter(each => each.from !== from), answer]
    learn()
    const role = answer.components.get(from)
    if (role?.of !== undefined) void client.definition(role.of).then(definition => { const opens = opensFrom(role, definition); if (opens !== undefined) drawn?.opensAt(opens) })
    return true
  }
  const begin = async (): Promise<void> => {
    const answer = await session.roles()
    if (!answer.done) { wrong = saidBy(answer); return }
    roles = (answer.seen as readonly Named<Data>[]).map(role => ({ name: String(role.name), for: ((role.role as { for?: string[] }).for ?? []).join(', ') }))
    const has = mineIn(await client.mine()).sessions.find(each => each.name === session.name)?.roles ?? []
    for (const role of has) if (!watches.some(each => each.from === role)) await watch(role)
  }
  const take = async (role: string): Promise<void> => { said = await session.request(undefined, role, 'take'); if (said.done) await watch(role) }
  const leave = async (role: string): Promise<void> => {
    const answer = await session.request(undefined, role, 'leave')
    if (answer.done) { watches.find(each => each.from === role)?.close(); watches = watches.filter(each => each.from !== role) }
    said = answer
  }
  const setSpeed = async (speed: number): Promise<void> => { if (change !== undefined) said = await session.request(change.from, '/', 'set', { session: { speed } }) }

  $effect(() => { void begin(); return () => { for (const each of watches) each.close() } })
  $effect(() => {
    if (place === undefined) return
    const made = createFerryMap({ element: place, style, chosen: name => { chosen = name }, wrong: why => { wrong = why } })
    drawn = made
    return () => { drawn = undefined; made.end() }
  })
  $effect(() => { drawn?.show(shown) })
  // What may be done with the whole session is told in a look at "/", which is answered from every role (58).
  $effect(() => {
    let old = false
    void Promise.all(watches.map(async ({ from }) => ({ from, seen: seenIn(await session.look(from, { component: '/' })) }))).then(looks => {
      if (old) return
      about = looks.find(({ seen }) => seen?.session !== undefined)?.seen?.session
      const { from, seen } = looks.find(each => (each.seen?.['may be changed']?.length ?? 0) > 0) ?? {}
      change = from === undefined ? undefined : { from, may: seen?.['may be changed'] ?? [] }
    })
    return () => { old = true }
  })
</script>

<div class="page">
  <aside>
    <header>
      <strong>{timeInWords(time, top?.date)}</strong>
      {#if change?.may.includes('set')}<label>Speed <select value={String(top?.speed ?? 1)} onchange={event => setSpeed(Number(event.currentTarget.value))}>{#each [...new Set([0, 1, 10, 60, top?.speed ?? 1])].sort((a, b) => a - b) as speed (speed)}<option value={String(speed)}>{speed === 0 ? 'stands' : `× ${speed}`}</option>{/each}</select></label>
      {:else if top !== undefined}<span class="quiet">× {top.speed}</span>{/if}
    </header>
    {#if broken !== undefined}<p class="wrong" role="alert">Not told anything now: {broken.why}. Trying again.</p>{/if}
    {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}

    <section aria-label="Roles">
      <h2>Roles</h2>
      <ul>
        {#each roles as role (role.name)}
          {@const has = watches.some(watch => watch.from === role.name)}
          <li><span><b>{role.name}</b> <span class="quiet">for {role.for}</span></span><button type="button" aria-label="{has ? 'Leave' : 'Take'} {role.name}" onclick={() => (has ? leave(role.name) : take(role.name))}>{has ? 'Leave' : 'Take'}</button></li>
        {/each}
      </ul>
      {#if watches.length === 0 && roles.length > 0}<p>Take a role to see what it sees.</p>{/if}
      {#if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}</p>{/if}
    </section>

    {#if card !== undefined}{#key card.name}<ComponentCard held={card} definition={definitions.get(card.of ?? '')} {session} {may} />{/key}{/if}
    {#each faults as fault (`${fault.component} ${fault.why}`)}<p class="wrong">{fault.component}: {fault.why}</p>{/each}

    <OwnSession {client} {session} about={top} {change} {goes} renewed={() => { void begin() }} over={() => { roles = [] }} />

    {#if watches.length > 0}
      <section aria-label="Written down">
        <h2>Written down</h2>
        <ol>{#each lines.slice(0, 50) as line (line.n)}<li><span class="quiet">{timeInWords(line.time, top?.date)}</span> {lineInWords(line)}</li>{:else}<li class="quiet">Nothing yet.</li>{/each}</ol>
      </section>
    {/if}
  </aside>
  <div class="map" bind:this={place}></div>
</div>

<style>
  .page { display: grid; grid-template-columns: 360px minmax(0, 1fr); height: 100dvh; }
  aside { display: grid; align-content: start; gap: 18px; overflow: auto; padding: 14px 16px; border-right: 1px solid var(--edge); background: var(--panel); }
  header { display: flex; align-items: center; justify-content: space-between; gap: 12px; } strong { font-size: 22px; font-variant-numeric: tabular-nums; }
  section { display: grid; gap: 8px; } h2 { font-size: 16px; } ul, ol { display: grid; gap: 6px; list-style: none; } li { overflow-wrap: anywhere; } ul li { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  ol { font-size: 12px; } .map { position: relative; min-height: 0; background: #cfdfe8; }
  @media (max-width: 760px) { .page { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); } .map { grid-row: 1; } aside { border-right: 0; border-top: 1px solid var(--edge); } }
</style>
