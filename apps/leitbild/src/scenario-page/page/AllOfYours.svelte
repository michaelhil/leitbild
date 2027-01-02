<script lang="ts">
  import { tick } from 'svelte'
  import type { Answer, BinAction, Definition, ListedBin, ListedOwn } from '@leitbild/scenario'
  import { type Messages, listIn } from './messages.ts'
  import ForgetMe from './ForgetMe.svelte'
  import { leavesIt } from './rights.ts'
  import Said from './Said.svelte'
  import { definitionsOf } from './scenarios.ts'
  import YourBin from './YourBin.svelte'
  import YourGroups from './YourGroups.svelte'
  import YourList from './YourList.svelte'
  import { type Became, type OfBin, asInBin, asOwn, asksEach, doneInWords, isGroup, liesInBin, numbersInWords, skippedInWords } from './yours.ts'

  /** All that is this person's own: every session and everything they kept, and below it what lies in the bin. Or, for whoever looks after the server, all that lies
   *  on it, whosever it is. */
  const { messages, out, looksAfter, saysSignIn = false }: {
    readonly messages: Messages
    /** One can sign in on this site, and this person has not. */
    readonly saysSignIn?: boolean
    /** Where this browser is told to forget who the person is. Undefined: it does not know it, as in a frame of another site. */
    readonly out: string | undefined
    /** Left out: this person's own. `endsForGood`: whether they may. */
    readonly looksAfter?: { readonly endsForGood: boolean }
  } = $props()
  let own = $state.raw<readonly ListedOwn[]>(), bin = $state.raw<readonly ListedBin[]>(), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map()), me = $state<string>(), numbers = $state.raw<readonly string[]>([]), skipped = $state.raw<ReturnType<typeof skippedInWords>>()
  let now = $state(Date.now()), wrong = $state.raw<Answer>(), busy = $state(false), toGo = $state(0), became = $state.raw<Became>(), says = $state<HTMLElement>()
  const all = $derived((own ?? []).map(one => asOwn(one, definitions))), groups = $derived(all.filter(isGroup)), things = $derived(all.filter(one => !isGroup(one)))
  const inBin = $derived((bin ?? []).map(one => asInBin(one, definitions)).sort((a, b) => Date.parse(b.since) - Date.parse(a.since)))

  /** Looks at both anew, and says whether they came. Where one did not, what stood here stays, and why is said. */
  const look = async (): Promise<boolean> => {
    const answers = await Promise.all((looksAfter === undefined ? ['mine', 'bin'] as const : ['everything'] as const).map(all => messages.list({ do: 'look', all })))
    wrong = answers.find(answer => !answer.done)
    if (wrong !== undefined) return false
    const told = answers.flatMap(answer => listIn<ListedOwn | ListedBin>(answer)), lie = told.filter(liesInBin), has = told.filter(one => !liesInBin(one)) as readonly ListedOwn[]
    numbers = looksAfter === undefined ? [] : numbersInWords(answers[0]!), skipped = looksAfter === undefined ? undefined : skippedInWords(answers[0]!)
    own = has, bin = lie, now = Date.now()
    void definitionsOf(messages, [...has, ...lie].flatMap(({ scenario }) => (scenario === undefined || (looksAfter !== undefined && scenario.startsWith('agent/')) ? [] : [scenario]))).then(found => { definitions = found })
    return true
  }
  const sends = async (of: readonly OfBin[], action: BinAction): Promise<Became> => {
    busy = true, toGo = of.length, became = undefined, left = undefined
    const its = await asksEach(messages, of, action, () => { toGo -= 1 })
    await look()
    busy = false, became = its
    // What was pressed is gone from the page: whoever goes by the keyboard goes on from what became of it.
    await tick()
    says?.focus()
    return its
  }
  let left = $state.raw<{ readonly called: string; readonly answer: Answer }>()
  const leaves = async (one: OfBin): Promise<void> => {
    if (me === undefined) return
    busy = true, became = undefined
    const answer = await leavesIt(messages, one.under, me)
    await look()
    busy = false, left = { called: one.called, answer }
    await tick()
    says?.focus()
  }
  $effect(() => {
    void look()
    // Who this person is, to tell in the bin whether they or somebody else laid a session there: the name they keep under says it.
    void messages.list({ do: 'look' }).then(answer => { me = answer.done ? answer['keeps under']?.slice('agent/'.length) : undefined })
  })
</script>

<!-- Whoever comes back from a session finds the list as it is now. -->
<svelte:document onvisibilitychange={() => { if (!document.hidden && !busy) void look() }} />
<main>
  <h1>{looksAfter === undefined ? 'All of yours' : 'Everything on this server'}</h1>
  {#if looksAfter !== undefined}<p>All sessions and all that somebody kept, whosever it is: names, sizes and times, and nothing of what is in them. Whoever has a role in a session that goes into the bin is put out of it.{looksAfter.endsForGood ? '' : ' You look after this server for a time: you end nothing for good.'}</p>{#if numbers.length > 0}<p>{numbers.join(' · ')}</p>{/if}{#if skipped !== undefined}<details class="skipped"><summary>{skipped.says}</summary><ul>{#each skipped.each as one, place (place)}<li>{one}</li>{/each}</ul></details>{/if}{/if}
  <p>{looksAfter === undefined ? 'Your sessions and what you kept. What you no longer need,' : 'What is no longer needed,'} lay in the bin: from there you can bring it back for as long as the bin holds it. <a class="bin" href="#bin">In the bin{bin === undefined ? '' : `: ${bin.length}`}</a></p>
  {#if wrong !== undefined}<p class="wrong" role="alert"><Said answer={wrong} /></p>{/if}
  {#if busy}<p role="status">{toGo === 0 ? 'Looking …' : `${toGo} to go …`}</p>{/if}
  {#if became !== undefined}
    {@const { action, done, refused } = became}
    <div class="became" tabindex="-1" bind:this={says}>
      {#if done.length > 0}<p role="status">{doneInWords(became)} {#if action === 'take out'}<button type="button" onclick={() => sends(done, 'bring back')}>Bring {done.length === 1 ? 'it' : 'them'} back</button>{/if}</p>{/if}
      {#if refused.length > 0}<div class="wrong" role="alert"><p>{refused.length === 1 ? 'This one did not go through:' : `${refused.length} did not go through:`}</p>
        <ul>{#each refused as { under, called, answer } (under)}<li><b>{called}</b> ({under.split('/').at(-1)}): <Said {answer} /></li>{/each}</ul></div>{/if}
    </div>
  {/if}
  {#if left !== undefined}<div class="became" tabindex="-1" bind:this={says}><p role={left.answer.done ? 'status' : 'alert'} class:wrong={!left.answer.done}><b>{left.called}</b>: <Said answer={left.answer} /></p></div>{/if}
  {#if own !== undefined && bin !== undefined}
    <YourGroups {messages} all={groups} ofAll={looksAfter !== undefined} {saysSignIn} />
    <YourList all={things} ofAll={looksAfter !== undefined} {now} {busy} looks={look} laysInBin={of => sends(of, 'take out')} leavesIt={looksAfter === undefined && me !== undefined ? leaves : undefined} />
    <YourBin all={inBin} {me} ends={looksAfter?.endsForGood !== false} {now} {busy} asksFor={(one, action) => sends([one], action)} />
  {:else if wrong === undefined}<p role="status">Looking …</p>{/if}
  {#if out !== undefined}<ForgetMe {out} />{/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 20px; width: 100%; max-width: 1080px; margin: 0 auto; padding: 32px 16px 48px; }
  .bin { white-space: nowrap; }
  .skipped ul { display: grid; gap: 4px; margin-top: 8px; padding-left: 1.4em; list-style: disc; overflow-wrap: anywhere; }
  .became { display: grid; gap: 10px; padding: 12px 16px; border: 1px solid var(--lb-line-strong); border-radius: 12px; background: var(--lb-surface); } .became ul { display: grid; gap: 4px; padding-left: 1.4em; list-style: disc; overflow-wrap: anywhere; }
</style>
