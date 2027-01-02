<script lang="ts">
  import { untrack } from 'svelte'
  import type { Answer } from '@leitbild/scenario'
  import { type Asks, type Me, sends, showsAt } from './account.ts'
  import { type Device, type YourWay, type YourWays, withPasskey } from './passkey.ts'
  import Said from './Said.svelte'
  import { secondsInWords } from './in-words.ts'

  /** The ways by which whoever is signed in signs in: which there are, one more, one less. Before any of that, and before the account is deleted, one signs in again. */
  const { asks, me, device, ways, looks, came }: {
    readonly asks: Pick<Asks, 'ask' | 'lettingIn'>; readonly me: Me
    /** Undefined: this browser has no passkeys. */
    readonly device: Device | undefined
    /** What the site says of them, and how it is asked again. */
    readonly ways: YourWays; readonly looks: () => Promise<unknown>
    /** Somebody came back from another service for this. */
    readonly came: 'confirmed' | 'added' | undefined
  } = $props()
  const ADDED = 'That way was added. You can sign in with it from now on.'
  let busy = $state<string>(), wrong = $state.raw<Answer>(), told = $state(untrack(() => (came === 'added' ? ADDED : undefined))), takesOff = $state<string>()
  const services = $derived(me['sign in with'] ?? []), passkeys = $derived(me['with a passkey'] === true), holds = $derived(ways['signed in again for'])
  const hasPasskey = $derived(ways.ways.some(way => way.with === 'passkey')), can = $derived(ways.ways.filter(way => way['works now']))
  /** With these one signs in again: each service once, and the device once, however many of each there are. */
  const again = $derived(services.filter(({ name }) => can.some(way => way.with === name)))
  /** Two passkeys may be of one day, and of a service nothing tells one account there from another. */
  const since = ({ made }: YourWay): string => (made === undefined ? '' : `, made on ${new Date(made).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' })}`)

  const does = async (words: string, what: () => Promise<Answer | undefined>, done?: string): Promise<void> => {
    busy = words, wrong = undefined, told = undefined
    const answer = await what()
    if (answer?.done === true) told = done
    else wrong = answer ?? { done: false, because: 'server', why: 'The server did not answer.', instead: 'Look what is so now, then try again.' }
    await looks()
    busy = undefined, takesOff = undefined
  }
  const asksDevice = (what: 'confirm' | 'add', done?: string): void => { if (device !== undefined) void does('Your device asks you …', () => withPasskey({ ...asks, device }, what), done) }
  const goes = (service: string, what: 'confirm' | 'add'): void => { busy = 'You are taken there …'; location.href = showsAt(asks.lettingIn, service, location.pathname, what) }
</script>

<section aria-labelledby="ways">
  <h2 id="ways">How you sign in</h2>
  <ul>
    {#each ways.ways as way, at (at)}<li>
      <span>{way.called}{since(way)}{way['just used'] && ways.ways.length > 1 ? ' · you signed in again with this one just now, so it stays' : ''}{way['works now'] ? '' : ' · does not work on this site just now'}</span>
      {#if holds !== undefined && !way['just used']}
        {#if takesOff === way.id}<div role="group" aria-label="Before it is taken off">
          <p>Nobody gets into your account with it any more. You are signed out in every browser but this one, and AIs that you let in can do nothing more.{way.with === 'passkey' ? ' The passkey stays on your device, and opens nothing: remove it there too.' : ''}</p>
          {#if ways.ways.length === 2}<p><strong>Then one way in is left. If you lose that one too, the account is lost for good:</strong> nobody can give it back to you, not even whoever looks after this site. If you can, add another way before you take this one off.</p>{/if}
          <p class="press"><button type="button" class="wrong" disabled={busy !== undefined} onclick={() => void does('It is taken off …', () => sends(asks.ask, `${asks.lettingIn}/ways`, { 'take off': way.id }), 'That way was taken off. Every other browser is signed out.')}>Take it off</button> <button type="button" disabled={busy !== undefined} onclick={() => { takesOff = undefined }}>Keep it</button></p>
        </div>{:else}<button type="button" disabled={busy !== undefined} aria-label="Take off {way.called}{since(way)} …" onclick={() => { takesOff = way.id }}>Take off …</button>{/if}
      {/if}</li>{/each}
  </ul>
  {#if ways.ways.length < 2}<p><strong>This is your only way in. If you lose it, the account is lost for good:</strong> nobody can give it back to you, not even whoever looks after this site, for it does not know who anybody is. Add a second way now{passkeys ? ', best a passkey on another device, as your phone' : ''}. The only way in cannot be taken off: add another first, or delete the account.</p>{/if}
  {#if hasPasskey}<p class="quiet">A passkey that is kept by Windows alone is gone with that computer. One that your phone, your browser or a password manager keeps in an account of its own is there on your next device too, as long as you get into that account.</p>{/if}
  {#if wrong !== undefined}<p class="wrong" role="alert"><Said answer={wrong} /></p>{/if}
  {#if told !== undefined}<p role="status">{told}</p>{/if}
  {#if busy !== undefined}<p role="status">{busy}</p>
  {:else if holds === undefined}
    <p>To add a way, take one off or delete the account, first sign in again with a way that you have. That holds for ten minutes, in this browser alone.</p>
    <p class="press">{#each again as { name, called } (name)}<button type="button" onclick={() => goes(name, 'confirm')}>Sign in again with {called}</button>{/each}
      {#if hasPasskey && passkeys && device !== undefined}<button type="button" onclick={() => asksDevice('confirm')}>Sign in again with a passkey</button>{/if}</p>
    {#if can.length === 0}<p class="wrong">This site takes none of your ways of signing in just now, so nothing of this can be changed until it does. That is a fault of the site.{me.responsible === undefined ? '' : ` You can tell ${me.responsible.address}.`}</p>
    {:else if again.length === 0 && device === undefined}<p class="wrong">This browser has no passkeys. Take another one.</p>{/if}
  {:else}
    <p>You signed in again. For {secondsInWords(Math.max(60, Math.ceil(holds / 60) * 60))} at most you can add a way, take one off or delete the account.</p>
    <p class="press">{#if passkeys && device !== undefined}<button type="button" class="first" onclick={() => asksDevice('add', ADDED)}>Add a passkey</button>{/if}
      {#each services as { name, called } (name)}<button type="button" onclick={() => goes(name, 'add')}>Add {ways.ways.some(way => way.with === name) ? 'another account' : 'an account'} at {called}</button>{/each}</p>
    {#if passkeys}<p class="quiet">A passkey is kept by your phone, your computer or a password manager, and opens with your fingerprint, face or PIN. Whoever can unlock that device can come in with it, add a way of their own and take off yours, for good. {device === undefined ? 'This browser has none: take another one to add a passkey.' : 'Where your browser asks, choose where to keep it: on this device, or on your phone by a code that it reads from the screen.'}</p>{/if}
  {/if}
</section>

<style>
  section { display: grid; gap: 14px; } h2 { margin-top: 14px; }
  ul { border: 1px solid var(--lb-line); background: var(--lb-surface); } li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; overflow-wrap: anywhere; } li + li { border-top: 1px solid var(--lb-line); }
  div { display: grid; flex: 1 1 100%; gap: 10px; } .press { display: flex; flex-wrap: wrap; gap: 10px; }
</style>
