<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { callsGroup, madeIn } from './groups.ts'
  import type { Messages } from './messages.ts'
  import { peopleInWords } from './rights.ts'
  import Said from './Said.svelte'
  import type { Own } from './yours.ts'

  /** The groups of people this person is in, and a new one. Or, for whoever looks after the server, all groups. */
  const { messages, all, ofAll = false, saysSignIn }: {
    readonly messages: Messages; readonly all: readonly Own[]; readonly ofAll?: boolean
    /** One can sign in on this site, and this person has not. */
    readonly saysSignIn: boolean
  } = $props()
  let isNew = $state(false), called = $state(''), busy = $state(false), said = $state.raw<Answer>()
  const sorted = $derived([...all].sort((a, b) => a.called.localeCompare(b.called, undefined, { numeric: true })))
  const makes = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    busy = true
    said = await callsGroup(messages, undefined, called.trim())
    busy = false
    const name = madeIn(said)
    if (name !== undefined) location.href = writeAddress({ group: name })
  }
</script>

<section aria-labelledby="groups">
  <h2 id="groups">{ofAll ? 'Groups' : 'Your groups'}</h2>
  {#if !ofAll}<p class="quiet">A group of people, such as a class. What you share with a group, everybody in it can use, and whoever joins it later.</p>{/if}
  {#if sorted.length > 0}<ul>{#each sorted as one (one.under)}
    <li><a href={writeAddress({ group: one.name.slice('group/'.length) })}>{one.called}</a> <span class="quiet">{[peopleInWords(one.people ?? 0), ...(one.may === 'in charge' ? ['you are in charge'] : []), ...(one.whose === undefined ? [] : [`in charge: ${one.whose.called ?? 'a visitor'} (${one.whose.person.slice(-4)})`])].join(' · ')}</span></li>
  {/each}</ul>{:else if ofAll}<p>There are none.</p>{/if}
  {#if !ofAll}
    {#if !isNew}<div><button type="button" onclick={() => { isNew = true }}>New group</button></div>
    {:else}<form onsubmit={makes}>
      {#if saysSignIn}<p class="quiet">You are not signed in: this browser alone knows that the group is yours. <a href={writeAddress({ account: true })}>Sign in</a> first, or you lose it with this browser.</p>{/if}
      <!-- svelte-ignore a11y_autofocus -->
      <label>What is it called? <input type="text" required maxlength="60" autofocus placeholder="e.g. Class 2B" bind:value={called} /></label>
      <button class="first" disabled={busy || called.trim() === ''}>Make the group</button> <button type="button" onclick={() => { isNew = false }}>Not now</button>
      {#if said !== undefined && !said.done}<p class="wrong" role="alert"><Said answer={said} /></p>{/if}
    </form>{/if}
  {/if}
</section>

<style>
  section { display: grid; gap: 10px; } ul { display: grid; gap: 6px; } li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 14px; padding: 10px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); overflow-wrap: anywhere; } li a { font-weight: 600; }
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; } form label { display: grid; gap: 4px; flex: 0 1 320px; } form p { flex: 1 1 100%; }
</style>
