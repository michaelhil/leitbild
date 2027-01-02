<script lang="ts">
  import { tick } from 'svelte'
  import type { Answer, LimitSaid, ListedLimit } from '@leitbild/scenario'
  import { numberInWords } from './in-words.ts'
  import { byWhom, limitsOfHost, moreInWords, unitInWords, valueInWords } from './limits.ts'
  import { type Messages, listIn, saidBy } from './messages.ts'
  import Said from './Said.svelte'

  /** Every limit, with what it is for, what it is now, and who can change it. */
  const { messages, lettingIn, ask, setsThem, withPasskeysAlone }: { readonly messages: Messages; readonly lettingIn: string;
    /** This person looks after the server, and sets those here that the server of the sessions holds. */
    readonly setsThem: boolean; readonly ask: (address: string, how?: RequestInit) => Promise<Response>
    /** How many accounts there are that only a passkey opens. Undefined: this person does not look after the site, or there are no passkeys here. */
    readonly withPasskeysAlone: number | undefined } = $props()
  let ofSessions = $state.raw<Answer>(), ofHost = $state.raw<Answer>()
  let changes = $state<string>(), number = $state<number | null>(null), busy = $state(false), said = $state.raw<{ readonly name: string; readonly answer: Answer }>(), field = $state<HTMLInputElement>()
  const came = $derived([ofSessions, ofHost].filter(answer => answer !== undefined)), all = $derived(byWhom(came.flatMap(answer => listIn<ListedLimit>(answer))))
  // Each is shown as it comes: where one does not answer, the other still does.
  const look = (): Promise<void> => messages.list({ do: 'look', all: 'limits' }).then(answer => { ofSessions = answer })
  const begins = async ({ name, is }: ListedLimit): Promise<void> => { changes = name, number = is === 'off' ? null : is, said = undefined; await tick(); field?.focus() }
  const ends = async (name: string): Promise<void> => { changes = undefined; await tick(); document.getElementById(`change ${name}`)?.focus() }
  const sets = async (name: string, is: LimitSaid): Promise<void> => {
    busy = true
    const answer = await messages.send({ do: 'request', name: 'limits', action: 'set', with: { [name]: is } })
    said = { name, answer }
    if (answer.done) await look()
    busy = false
    if (answer.done) await ends(name)
  }
  $effect(() => {
    void look()
    void limitsOfHost(ask, lettingIn).then(answer => { ofHost = answer })
  })
</script>

<main>
  <h1>All limits</h1>
  <p>Many people share this server, and its room has an end. Here stand its limits, each with what it is for, what it is now and who can change it. Where one stands in your way, tell whoever runs the server.</p>
  {#each came as answer, at (at)}{#if !answer.done}<p class="wrong" role="alert"><Said {answer} /></p>{/if}{/each}
  {#if came.length < 2}<p role="status">Looking …</p>{/if}
  {#if all.length > 0}
    <table>
      <thead><tr><th scope="col">What it is for</th><th scope="col">What it is now</th><th scope="col">Its name</th></tr></thead>
      {#each all as { title, means, limits } (title)}
        <tbody>
          <tr class="who"><th scope="rowgroup" colspan="3">{title} <span class="quiet">{means}</span></th></tr>
          {#each limits as limit, at (at)}<tr><th scope="row">{limit.means}</th><td><span class:off={limit.is === 'off'}>{valueInWords(limit)}</span>{#each moreInWords(limit) as words, at (at)}<p class="quiet">{words}</p>{/each}{#if limit.name === 'passkeyAccounts' && withPasskeysAlone !== undefined}<p class="quiet">now there are {numberInWords(withPasskeysAlone)}</p>{/if}
            {#if said?.name === limit.name}<p role="status" class:wrong={!said.answer.done}>{saidBy(said.answer)}</p>{/if}
            {#if setsThem && limit.holds !== undefined}
              {#if changes === limit.name}
                <form onsubmit={event => { event.preventDefault(); if (number !== null) void sets(limit.name, number) }}>
                  <label>{limit.name}{unitInWords(limit) === '' ? '' : `, in ${unitInWords(limit)}`} <input type="number" min="0" step="any" required bind:this={field} bind:value={number} /></label>
                  {#if number !== null && number > 0}<p class="quiet">{valueInWords({ is: number, in: limit.in })}, {limit.holds}</p>{/if}
                  <button class="first" disabled={busy}>Set</button>
                  {#if limit.is !== 'off'}<button type="button" disabled={busy} onclick={() => sets(limit.name, 'off')}>Switch off</button>{/if}
                  {#if limit['as built'] !== undefined}<button type="button" disabled={busy} onclick={() => sets(limit.name, 'as built')}>As the program has it</button>{/if}
                  <button type="button" onclick={() => ends(limit.name)}>Not now</button>
                </form>
              {:else}<button type="button" id="change {limit.name}" aria-label="Change {limit.name}" disabled={busy} onclick={() => begins(limit)}>Change</button>{/if}
            {/if}</td><td class="quiet">{limit.name}</td></tr>{/each}
        </tbody>
      {/each}
    </table>
  {/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 960px; margin: 0 auto; padding: 32px 16px 48px; }
  table { width: 100%; border-collapse: collapse; border: 1px solid var(--lb-line); background: var(--lb-surface); } th, td { padding: 8px 12px; border-top: 1px solid var(--lb-line); text-align: left; vertical-align: top; overflow-wrap: anywhere; }
  tbody th { font-weight: 400; } td { min-width: 7em; } td.quiet { font-size: 13px; } .off { font-style: italic; }
  td button { min-height: 28px; padding: 2px 10px; } form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; } form label, form p { flex: 1 1 100%; } form input { width: 100%; min-width: 0; }
  .who th { padding-top: 24px; font-weight: 600; } .who span { display: block; font-weight: 400; font-size: 14px; }
</style>
