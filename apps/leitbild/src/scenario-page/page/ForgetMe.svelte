<script lang="ts">
  import { tick } from 'svelte'
  import { writeAddress } from './address.ts'
  import { forgetsMe } from './forget.ts'

  /** On a computer that others use too: this browser forgets who the person is, and whoever comes next is somebody new. It is asked first, for nothing brings it back. */
  const { out }: {
    /** Where the browser is told to forget. */
    readonly out: string
  } = $props()
  let asks = $state(false), busy = $state(false), wrong = $state(false), leave = $state<HTMLButtonElement>(), begin = $state<HTMLButtonElement>()
  const opens = async (): Promise<void> => { asks = true, wrong = false; await tick(); leave?.focus() }
  const leaves = async (): Promise<void> => { asks = false, wrong = false; await tick(); begin?.focus() }
  const forgets = async (): Promise<void> => {
    busy = true, wrong = false
    // The page begins anew, as somebody new: what it shows now is the other person's.
    if (await forgetsMe({ out, ask: fetch, kept: [() => localStorage, () => sessionStorage] })) location.replace(writeAddress({}))
    else busy = false, wrong = true
  }
</script>

<section aria-labelledby="forget">
  <h2 id="forget">On a computer that others use too</h2>
  <p class="quiet">Whoever uses this browser after you is taken for you: they see your sessions and what you kept, and can change and end them.</p>
  {#if asks}<div role="group" aria-label="Before this browser forgets you">
    <p>You cannot come back as the same person then: nothing on this page is yours any more, also not from this browser, and nobody can bring it back to you. It is not deleted. The older scenes that this browser remembers are forgotten too.</p>
    <p>Where only you are in charge of a session, nobody is then. To keep it, first put a second person in charge, under “Who is in”.</p>
    <p>Close all other pages of this site in this browser too.</p>
    <button type="button" disabled={busy} onclick={forgets}>Forget me</button> <button type="button" bind:this={leave} disabled={busy} onclick={leaves}>No</button>
  </div>{:else}<p><button type="button" bind:this={begin} onclick={opens}>Forget me in this browser …</button></p>{/if}
  {#if wrong}<p class="wrong" role="alert">The server did not answer, and this browser still knows you. Try again.</p>{/if}
</section>

<style>section { display: grid; gap: 10px; } [role=group] p { margin-bottom: 8px; }</style>
