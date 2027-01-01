<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { saidBy } from './messages.ts'

  /** What this person calls themselves, if they wish to say it. It stands where a role is taken and under "Who is in". */
  const { me, inCharge, changed, asks }: {
    /** Where this browser says it. */
    readonly me: string
    /** Who is in charge is named to whoever is not let in, and to everybody who looks who is in charge. */
    readonly inCharge: boolean
    /** It is said now: what tells names is looked at again. */
    readonly changed: () => unknown
    /** The words before the field, where they are not those of a session. */
    readonly asks?: string
  } = $props()
  let called = $state(''), isCalled = $state<string>(), wrong = $state<string>()
  type Back = Answer & { readonly called?: string }
  $effect(() => { void fetch(me).then(answer => answer.json() as Promise<Back>).then(its => { isCalled = its.called ?? ''; if (called === '') called = isCalled }).catch(() => undefined) })
  /** Also when the field is left: whoever writes a name and then takes a role has said it. */
  const saves = async (): Promise<void> => {
    const now = called.trim()
    if (now === (isCalled ?? '')) return
    const back = await fetch(me, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ called: now }) }).then(answer => answer.json() as Promise<Back>).catch(() => undefined)
    wrong = back === undefined ? 'The server did not answer. Try again.' : back.done ? undefined : saidBy(back)
    if (back?.done !== true) return
    isCalled = back.called ?? ''
    await changed()
  }
</script>

<form onsubmit={event => { event.preventDefault(); void saves() }}>
  <label>{asks ?? (inCharge ? 'Your name, for everybody who has the address' : 'Your name, for whoever is in charge of the session')} <input maxlength="60" placeholder="if you like" bind:value={called} onchange={() => void saves()} /></label><button disabled={called.trim() === (isCalled ?? '')}>Save</button>
  <p class="quiet">Nobody checks it.</p>
  {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}
</form>

<style>form { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; } label { display: grid; gap: 4px; flex: 1 1 260px; max-width: 420px; } input { max-width: 100%; }</style>
