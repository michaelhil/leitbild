<script lang="ts">
  import { untrack } from 'svelte'
  import type { Answer, Definition } from '@leitbild/scenario'
  import { GOALS, goalsIn, oneStartAtOnce } from '@leitbild/view'
  import { linkIn, scenarioWithLink, writeAddress } from './address.ts'
  import type { Messages } from './messages.ts'
  import { pictureOf } from './pictures.ts'
  import { type Rights, goesIn, looksAtRights } from './rights.ts'
  import Said from './Said.svelte'
  import { type Role, labelOf, rolesIn, whenLeftInWords } from './scenarios.ts'
  import StartFrom from './StartFrom.svelte'
  import WhoIsIn from './WhoIsIn.svelte'

  /** One scenario: what it is, its roles, and a start from one of them. An address with a scenario alone starts nothing by itself. */
  const { messages, scenario, view, named, isSignedIn }: { readonly messages: Messages; readonly scenario: string; readonly view: string | undefined; readonly named: (name: string) => void; readonly isSignedIn: boolean } = $props()
  /** What somebody kept has rights of its own, under its name with no number. Undefined: people wrote it, and it is for everybody. */
  const kept = $derived(scenario.startsWith('agent/') ? scenario.replace(/#\d+$/, '') : undefined)
  let rights = $state.raw<Rights>()
  let definition = $state.raw<Definition | null>(), roles = $state.raw<readonly Role[]>(), wrong = $state.raw<Answer>(), starting = $state(false), pressed = $state<string>()
  $effect(() => {
    void (async (): Promise<void> => {
      // Whoever comes by a link is let in first. It may be shut and they have it all the same: then the look says so.
      const link = kept === undefined ? undefined : linkIn(location.hash), went = link === undefined ? undefined : await goesIn(messages, kept!, link), found = await messages.definition(scenario)
      // Why it did not come: it is not there, or the server says something else.
      const why = found === undefined ? await messages.send({ do: 'look at definitions', name: scenario }) : undefined
      if (why?.done === false) wrong = went?.done === false ? went : why.because === 'name' ? undefined : why
      definition = found ?? null
      if (found === undefined) return
      untrack(() => named(labelOf(found)))
      if (kept !== undefined) void looksAtRights(messages, kept).then(its => { rights = its === undefined || 'out' in its ? undefined : its })
      roles = await rolesIn(messages, scenario)
    })()
  })
  const picture = $derived(pictureOf(scenario.replace(/#\d+$/, '')))
  const goals = $derived(goalsIn(definition?.parameters?.objectives?.is))
  const starts = oneStartAtOnce(underWay => { starting = underWay })
  const start = async (role?: string): Promise<void> => {
    if (!starting) pressed = role, wrong = undefined
    const answer = await starts.start(() => messages.send({ do: 'start', scenario }))
    if (answer === undefined) return
    if (answer.done && answer.session !== undefined) { location.href = writeAddress({ session: answer.session, ...(role === undefined ? {} : { role }), ...(view === undefined ? {} : { view }) }); return }
    wrong = answer
  }
</script>

<svelte:window onpageshow={starts.shownAgain} />
<main>
  {#if definition === null}<p class="wrong" role="alert">{#if wrong !== undefined}<Said answer={wrong} />{:else}There is no scenario {scenario} for you.{/if}</p><p><a href={writeAddress({})}>To the scenarios</a></p>
  {:else if definition !== undefined}
    <h1>{labelOf(definition)}</h1>
    {#if picture !== undefined}<img src={picture} alt="" width="640" height="360" />{/if}
    <p>{definition.means}</p>
    {#if goals.length > 0}<h2>{GOALS}</h2><ul>{#each goals as goal, at (at)}<li>{goal}</li>{/each}</ul>{/if}
    <p class="quiet">{whenLeftInWords(definition.session)}</p>
    <p class="quiet">{kept !== undefined && rights?.open !== true ? 'Only you come into a session you start of it, until you let others in.' : 'Everybody who has the address of a session you start of it can come in, until you say otherwise there.'}</p>
    {#if kept !== undefined && rights !== undefined && rights.people.some(({ isYou, word }) => word === 'in charge' && !isYou)}<p class="quiet">Kept by {rights.people.find(({ name }) => name === kept.split('/')[1])?.called ?? 'somebody else'}.</p>{/if}
    {#if kept !== undefined && rights !== undefined}<WhoIsIn {messages} of={kept} addressBy={link => scenarioWithLink(kept, link)} roles={[]} {rights} changed={its => { rights = its ?? rights }} me={undefined} {isSignedIn} kept={{ called: labelOf(definition), earlier: !definition.name.endsWith('#1'), isNamed: isSignedIn }} />{/if}
    {#if roles !== undefined}
      <StartFrom {roles} {starting} {pressed} refused={wrong} {start} />
    {/if}
  {:else}<p role="status">Looking …</p>{/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 48px; }
  ul { display: grid; gap: 6px; padding-left: 1.4em; list-style: disc; overflow-wrap: anywhere; }
  img { display: block; width: 100%; max-width: 640px; height: auto; border: 1px solid var(--lb-line); border-radius: 12px; }
</style>
