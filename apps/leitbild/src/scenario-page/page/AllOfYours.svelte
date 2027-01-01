<script lang="ts">
  import { tick } from 'svelte'
  import type { Answer, BinAction, Definition, ListedBin, ListedOwn } from '@leitbild/scenario'
  import { type Messages, listIn } from './messages.ts'
  import ForgetMe from './ForgetMe.svelte'
  import Said from './Said.svelte'
  import { definitionsOf } from './scenarios.ts'
  import YourBin from './YourBin.svelte'
  import YourList from './YourList.svelte'
  import { type Became, type OfBin, asInBin, asOwn, asksEach, doneInWords } from './yours.ts'

  /** All that is this person's own: every session and everything they kept, and below it what lies in the bin. */
  const { messages, out }: {
    readonly messages: Messages
    /** Where this browser is told to forget who the person is. Undefined: it does not know it, as in a frame of another site. */
    readonly out: string | undefined
  } = $props()
  let own = $state.raw<readonly ListedOwn[]>(), bin = $state.raw<readonly ListedBin[]>(), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map()), me = $state<string>()
  let now = $state(Date.now()), wrong = $state.raw<Answer>(), busy = $state(false), left = $state(0), became = $state.raw<Became>(), says = $state<HTMLElement>()
  const all = $derived((own ?? []).map(one => asOwn(one, definitions)))
  const inBin = $derived((bin ?? []).map(one => asInBin(one, definitions)).sort((a, b) => Date.parse(b.since) - Date.parse(a.since)))

  /** Looks at both anew, and says whether they came. Where one did not, what stood here stays, and why is said. */
  const look = async (): Promise<boolean> => {
    const [mine, lies] = await Promise.all([messages.list({ do: 'look', all: 'mine' }), messages.list({ do: 'look', all: 'bin' })])
    wrong = [mine, lies].find(answer => !answer.done)
    if (wrong !== undefined) return false
    const has = listIn<ListedOwn>(mine), lie = listIn<ListedBin>(lies)
    own = has, bin = lie, now = Date.now()
    void definitionsOf(messages, [...has, ...lie].flatMap(({ scenario }) => (scenario === undefined ? [] : [scenario]))).then(found => { definitions = found })
    return true
  }
  const sends = async (of: readonly OfBin[], action: BinAction): Promise<Became> => {
    busy = true, left = of.length, became = undefined
    const its = await asksEach(messages, of, action, () => { left -= 1 })
    await look()
    busy = false, became = its
    // What was pressed is gone from the page: whoever goes by the keyboard goes on from what became of it.
    await tick()
    says?.focus()
    return its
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
  <h1>All of yours</h1>
  <p>Your sessions and what you kept. What you no longer need, lay in the bin: from there you can bring it back for as long as the bin holds it. <a class="bin" href="#bin">In the bin{bin === undefined ? '' : `: ${bin.length}`}</a></p>
  {#if wrong !== undefined}<p class="wrong" role="alert"><Said answer={wrong} /></p>{/if}
  {#if busy}<p role="status">{left === 0 ? 'Looking …' : `${left} to go …`}</p>{/if}
  {#if became !== undefined}
    {@const { action, done, refused } = became}
    <div class="became" tabindex="-1" bind:this={says}>
      {#if done.length > 0}<p role="status">{doneInWords(became)} {#if action === 'take out'}<button type="button" onclick={() => sends(done, 'bring back')}>Bring {done.length === 1 ? 'it' : 'them'} back</button>{/if}</p>{/if}
      {#if refused.length > 0}<div class="wrong" role="alert"><p>{refused.length === 1 ? 'This one did not go through:' : `${refused.length} did not go through:`}</p>
        <ul>{#each refused as { under, called, answer } (under)}<li><b>{called}</b> ({under.split('/').at(-1)}): <Said {answer} /></li>{/each}</ul></div>{/if}
    </div>
  {/if}
  {#if own !== undefined && bin !== undefined}
    <YourList {all} {now} {busy} looks={look} laysInBin={of => sends(of, 'take out')} />
    <YourBin all={inBin} {me} {now} {busy} asksFor={(one, action) => sends([one], action)} />
  {:else if wrong === undefined}<p role="status">Looking …</p>{/if}
  {#if out !== undefined}<ForgetMe {out} />{/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 20px; width: 100%; max-width: 1080px; margin: 0 auto; padding: 32px 16px 48px; }
  .bin { white-space: nowrap; }
  .became { display: grid; gap: 10px; padding: 12px 16px; border: 1px solid var(--lb-line-strong); border-radius: 12px; background: var(--lb-surface); } .became ul { display: grid; gap: 4px; padding-left: 1.4em; list-style: disc; overflow-wrap: anywhere; }
</style>
