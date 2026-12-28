<script lang="ts">
  import { untrack } from 'svelte'
  import type { Definition } from '@leitbild/scenario'
  import { STARTING, oneStartAtOnce } from '@leitbild/view'
  import { writeAddress } from './address.ts'
  import { type Messages, saidBy } from './messages.ts'
  import { type Role, labelOf, rolesIn, whenLeftInWords, whomInWords } from './scenarios.ts'

  /** One scenario: what it is, its roles, and a start from one of them. An address with a scenario alone starts nothing by itself. */
  const { messages, scenario, view, named }: { readonly messages: Messages; readonly scenario: string; readonly view: string | undefined; readonly named: (name: string) => void } = $props()
  let definition = $state.raw<Definition | null>(), roles = $state.raw<readonly Role[]>(), wrong = $state<string>(), starting = $state(false), pressed = $state<string>()
  const mine = $derived((roles ?? []).filter(role => role.for.some(each => each !== 'engine' && each !== 'ai')))
  $effect(() => {
    void messages.definition(scenario).then(async found => {
      // Why it did not come: it is not there, or the server says something else.
      const why = found === undefined ? await messages.send({ do: 'look at definitions', name: scenario }) : undefined
      if (why?.done === false && why.because !== 'name') wrong = saidBy(why)
      definition = found ?? null
      if (found !== undefined) untrack(() => named(labelOf(found)))
    })
    void rolesIn(messages, scenario).then(found => { roles = found })
  })
  const starts = oneStartAtOnce(underWay => { starting = underWay })
  const start = async (role?: string): Promise<void> => {
    if (!starting) pressed = role, wrong = undefined
    const answer = await starts.start(() => messages.send({ do: 'start', scenario }))
    if (answer === undefined) return
    if (answer.done && answer.session !== undefined) { location.href = writeAddress({ session: answer.session, ...(role === undefined ? {} : { role }), ...(view === undefined ? {} : { view }) }); return }
    wrong = saidBy(answer)
  }
</script>

<svelte:window onpageshow={starts.shownAgain} />
<main>
  {#if definition === null}<p class="wrong" role="alert">{wrong ?? `There is no scenario ${scenario} for you.`}</p><p><a href={writeAddress({})}>To the scenarios</a></p>
  {:else if definition !== undefined}
    <h1>{labelOf(definition)}</h1>
    <p>{definition.means}</p>
    <p class="quiet">{whenLeftInWords(definition.session)}</p>
    {#if roles !== undefined}
      {#if roles.length > 0}<h2>Roles</h2>
        <ul>{#each roles as role (role.name)}
          <li><div><b>{role.name}</b> <span class="quiet">for {whomInWords(role)}</span><p>{role.means}</p>{#if starting && pressed === role.name}<p role="status">{STARTING}</p>{/if}</div>
            {#if mine.includes(role)}<button type="button" class="first" disabled={starting} aria-label="Start as {role.name}" onclick={() => start(role.name)}>Start as this</button>{/if}</li>
        {/each}</ul>{/if}
      {#if mine.length === 0}<p><button type="button" class="first" disabled={starting} onclick={() => start()}>Start</button></p>{#if starting}<p role="status">{STARTING}</p>{/if}{/if}
    {/if}
    {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}
  {:else}<p role="status">Looking …</p>{/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 48px; } ul { display: grid; gap: 10px; }
  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); } li div { flex: 1 1 300px; overflow-wrap: anywhere; } li p { font-size: 14px; }
</style>
