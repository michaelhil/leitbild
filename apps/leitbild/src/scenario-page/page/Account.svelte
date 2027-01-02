<script lang="ts">
  import { tick, untrack } from 'svelte'
  import type { Answer } from '@leitbild/scenario'
  import { type Asks, type Here, type Holds, type Me, cameBackAs, cameForWay, deletesAll, goesOnAt, goesOnNoMore, hereInWords, holdsRoles, leavesRoles, sends, signInAt, whatIsHere } from './account.ts'
  import { writeAddress } from './address.ts'
  import { saidBy } from './messages.ts'
  import Said from './Said.svelte'
  import { type For, type YourWays as Ways, deviceIn, looksAtWays, withPasskey } from './passkey.ts'
  import YourName from './YourName.svelte'
  import YourWays from './YourWays.svelte'
  import { isSession } from './yours.ts'

  /** Signing in, and what somebody who did can do with it. Nobody has to: a visitor uses all of the site. */
  const { asks, me, holds, looksAnew, tellsOthers }: {
    readonly asks: Asks; readonly holds: Holds
    readonly me: Me | undefined
    /** Who this browser is, is looked at again. */
    readonly looksAnew: () => unknown
    /** Every other page of this site in this browser is told that somebody else is here now. */
    readonly tellsOthers: () => void
  } = $props()
  const lettingIn = $derived(asks.lettingIn)
  const came = cameBackAs(location.hash), cameFor = cameForWay(location.hash), device = deviceIn(window), goesOn = untrack(() => goesOnAt(holds))
  let here = $state.raw<Here>(), wrong = $state.raw<Answer>(), busy = $state<string>(), told = $state<string>(), deletes = $state(false), isOut = $state(false), left = $state.raw<readonly string[]>([]), ways = $state.raw<Ways>()
  const services = $derived(me?.['sign in with'] ?? []), isIn = $derived(me?.['signed in'] === true), has = $derived(here === undefined ? [] : hereInWords(here))
  const passkeys = $derived(me?.['with a passkey'] === true), offers = $derived(services.length > 0 || passkeys)

  $effect(() => untrack(() => {
    if (came !== undefined || cameFor !== undefined) history.replaceState(null, '', writeAddress({ account: true }))
    if (came !== undefined) {
      tellsOthers()
      // Whoever is somebody other than the visitor of before is told so first: the session may be that visitor's, and then they cannot come into it.
      if (goesOn !== undefined) { goesOnNoMore(holds); if (came === 'new' || goesOn.byLink) { location.replace(goesOn.address); return } }
    }
    void looks()
  }))
  const looks = async (): Promise<void> => { const its = await whatIsHere(asks); if ('wrong' in its) wrong = its.wrong; else here = its, wrong = undefined }

  /** Of whoever is signed in. It is looked at again once the time is over in which they can change them. */
  const looksWays = async (): Promise<void> => { const its = await looksAtWays(asks); if ('wrong' in its) wrong = its.wrong; else ways = its }
  $effect(() => { if (isIn) untrack(() => void looksWays()) })
  $effect(() => {
    const holdsFor = ways?.['signed in again for']
    if (holdsFor === undefined) return
    const over = setTimeout(() => void looksWays(), (holdsFor + 1) * 1000)
    return () => clearTimeout(over)
  })

  const leavesForNow = async (): Promise<void> => {
    // Whoever comes back into the session may be another person than this visitor, and could not take a role that the visitor still has.
    const roles = (here?.own ?? []).filter(isSession).find(({ name }) => name === goesOn?.session)?.roles ?? []
    if (goesOn?.session !== undefined && roles.length > 0) { holdsRoles(holds, goesOn.session, roles); await leavesRoles(asks.messages, goesOn.session, roles) }
  }
  const goes = async (service: string, isNotMine: boolean): Promise<void> => {
    busy = 'You are taken there …'
    await leavesForNow()
    location.href = signInAt(lettingIn, service, location.pathname, isNotMine)
  }
  /** Somebody new reads first what cannot be made good later. */
  let begins = $state(false), before = $state<HTMLElement>()
  const readsFirst = async (): Promise<void> => { begins = true, wrong = undefined; await tick(); before?.focus() }
  const asksDevice = async (what: For): Promise<void> => {
    if (device === undefined) return
    busy = 'Your device asks you …', wrong = undefined
    const answer = await withPasskey({ ...asks, device, before: leavesForNow }, what)
    if (!answer.done) { busy = undefined, wrong = answer; return }
    // From here on it is as after coming back from a service.
    history.replaceState(null, '', `${writeAddress({ account: true })}#signed-in=${what === 'sign in' ? 'known' : 'new'}`)
    location.reload()
  }
  const signsOut = async (all: boolean): Promise<void> => {
    busy = 'You are signed out …'
    const back = await sends(asks.ask, `${lettingIn}/out`, all ? { all: true } : {})
    if (back?.done !== true) { busy = undefined, told = back === undefined ? 'The server did not answer. Try again.' : saidBy(back); return }
    tellsOthers()
    if (back.told !== undefined) { busy = undefined, told = back.told, isOut = true; return }
    location.href = writeAddress({})
  }
  const isDeleted = async (): Promise<void> => {
    left = [], told = undefined
    left = await deletesAll(asks, words => { busy = words })
    busy = undefined
    if (left.length > 0) { await looks(); return looksWays() }
    tellsOthers()
    location.href = writeAddress({})
  }
</script>

<!-- Whoever comes back by the button of the browser finds the page as it is now. -->
<svelte:window onpageshow={event => { if (event.persisted) location.reload() }} />
<main>
  <h1>{isIn ? 'Your account' : 'Sign in'}</h1>
  {#if wrong !== undefined}<p class="wrong" role="alert"><Said answer={wrong} /></p>{/if}
  {#if told !== undefined}<p role="status">{told}</p>{/if}
  {#if busy !== undefined}<p role="status">{busy}</p>
  {:else if isOut}<p><a href={writeAddress({})}>To the scenarios</a></p>
  {:else if me === undefined}<p role="status">Looking …</p>
  {:else if isIn}
    {#if came === 'new'}<p role="status">You are signed in. What is yours here is now yours in every browser in which you sign in.</p>
    {:else if came === 'known'}<p role="status">Welcome back. You have here what you had when you signed in before. What was made in this browser without signing in is there again when you sign out.</p>
      {#if goesOn !== undefined}<p><a href={goesOn.address}>Go on to where you were</a></p>{/if}{/if}
    <YourName me="{lettingIn}/me" inCharge={true} changed={looksAnew} asks="Your name, as others see it here" />
    <p>{has.length === 0 ? 'You have nothing here yet.' : `You have here: ${has.join(', ')}.`} <a href={writeAddress({ mine: true })}>All of yours</a></p>
    {#if ways !== undefined}<YourWays {asks} {me} {device} {ways} looks={looksWays} came={cameFor} />{/if}
    <h2>Sign out</h2>
    <p>Everything of yours stays, for when you sign in again. AIs that you let in from this browser can do nothing more.</p>
    <p class="press"><button type="button" onclick={() => signsOut(false)}>Sign out here</button> <button type="button" onclick={() => signsOut(true)}>Sign out everywhere</button></p>
    {#if !offers}<p class="wrong">Nobody can sign in here just now: if you sign out, you cannot come back until that works again.</p>{/if}
    <h2>Delete the account</h2>
    {#if left.length > 0}<div class="wrong" role="alert"><p>The account is still there, because this could not be done:</p><ul class="dots">{#each left as words, at (at)}<li>{words}</li>{/each}</ul></div>{/if}
    {#if ways?.['signed in again for'] === undefined}<p>First sign in again, under “How you sign in”.</p>
    {:else if !deletes}<p><button type="button" onclick={() => { deletes = true }}>Delete …</button></p>
    {:else}
      <p>Your name is taken away, you leave every role, your AIs too, and your talks with the assistant end. What you kept and the sessions that you alone are in charge of go into the bin, and from there for good after some days; so does a group that nobody else is in. Where others are in it and you alone are in charge, put one of them in charge first.
        A session that others are in charge of too stays. What you did in sessions of others stays written there, under a name made of chance; where somebody let you in by name, what you called yourself may stay beside it. This cannot be undone.</p>
      <p class="press"><button type="button" class="wrong" onclick={() => void isDeleted()}>Delete it for good</button> <button type="button" onclick={() => { deletes = false }}>Keep it</button></p>
    {/if}
  {:else if !offers}<p>{me.broken ?? 'Nobody can sign in here.'}</p>
  {:else}
    <p>You do not have to: without it you use everything here. Whoever signs in finds their sessions and all they kept in any browser, and does not lose them with this one.</p>
    {#if here === undefined && wrong === undefined}<p role="status">Looking what is in this browser …</p>
    {:else if has.length > 0}
      <p>In this browser there is: {has.join(', ')}. <a href={writeAddress({ mine: true })}>Look</a></p>
      <p>Is that yours? Then it is yours from now on wherever you sign in. If it is not, it waits in this browser until you sign out.</p>
      <p class="quiet">If you have signed in here before, you come back to that account, and what is in this browser waits as well.</p>
    {/if}
    {#if (here?.ais.length ?? 0) > 0}<p>Your AIs lose what they do here when you sign in. You can ask them in again.</p>{/if}
    {#if goesOn?.byLink && goesOn.session !== undefined}<p class="quiet">You came into the session by a link, and go back into it by the same link. If it lets in only so many, you may count once more, or find it full: then sign out, and you are in as before.</p>{/if}
    {#each services as { name, called } (name)}
      <p class="press">{#if has.length > 0}<button type="button" class="first" onclick={() => goes(name, false)}>It is mine: sign in with {called}</button> <button type="button" onclick={() => goes(name, true)}>Not mine: sign in with {called}</button>
        {:else}<button type="button" class="first" disabled={here === undefined} onclick={() => goes(name, false)}>Sign in with {called}</button>{/if}</p>
    {/each}
    {#if passkeys}
      <h2>{services.length > 0 ? 'Or with this device' : 'With this device'}</h2>
      <p>Your fingerprint, face or PIN opens a passkey, which your phone, your computer or a password manager keeps for you. It needs no account anywhere else, and your finger, face and PIN never leave the device.</p>
      {#if device === undefined}<p class="wrong">This browser has no passkeys. {services.length > 0 ? 'Sign in as above, or take another browser.' : 'Take another browser.'}</p>
      {:else}<p class="press"><button type="button" disabled={here === undefined} onclick={() => asksDevice('sign in')}>I have been here before</button>
        <button type="button" aria-expanded={begins} disabled={here === undefined} onclick={() => void readsFirst()}>I am new here</button></p>
        {#if begins}<div class="before" role="group" aria-label="Before you begin with a passkey" tabindex="-1" bind:this={before}>
          <p><strong>If you lose this passkey and have no other way in, the account is lost for good.</strong> Nobody can give it back to you, not even whoever looks after this site, for it does not know who anybody is. So add a second way as soon as you are signed in: a passkey on another device{services.length > 0 ? `, or ${services.map(({ called }) => called).join(' or ')}` : ''}.</p>
          <p>A passkey that is kept by Windows alone is gone with that computer. Where your browser asks where to keep it, your phone or a password manager is the better place.</p>
          <p>This begins a new account each time. If you have signed in here before in another way, sign in in that way, and add a passkey there.</p>
          <p class="press">{#if has.length > 0}<button type="button" class="first" onclick={() => asksDevice('new')}>What is in this browser is mine: begin</button> <button type="button" onclick={() => asksDevice('new, not mine')}>It is not mine: begin without it</button>
            {:else}<button type="button" class="first" onclick={() => asksDevice('new')}>Begin with a passkey</button>{/if} <button type="button" onclick={() => { begins = false }}>Not now</button></p>
        </div>{/if}{/if}
    {/if}
    {#if goesOn?.session !== undefined}<p><a href={goesOn.address}>Back to the session, without signing in</a></p>{/if}
    <h2>If you lose your way in</h2>
    <ul class="dots">
      <li>Then the account is lost for good. Nobody can give it back to you, not even whoever looks after this site, for it does not know who anybody is. So add a second way once you are signed in.</li>
      <li>What others are in charge of too goes on, and they can let in the new account that you then make. What you alone were in charge of stays as it is, with nobody in charge.</li>
      {#if passkeys}<li>A passkey that is kept by Windows alone is gone with that computer. Whoever can unlock a device of yours that has one can take over the account, for good.</li>{/if}
      <li>On a computer that others use too, sign out when you go.</li>
    </ul>
    <p class="quiet">{#if services.length > 0}Of what {services.map(({ called }) => called).join(' or ')} says, this site keeps one number by which it knows you again: no name, no address, no picture.{' '}{/if}{#if passkeys}Of a passkey it keeps a public key, which opens nothing, its number, and when it was made.{' '}{/if}<a href={writeAddress({ privacy: true })}>What this site keeps</a></p>
  {/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 48px; } h2 { margin-top: 14px; }
  .press { display: flex; flex-wrap: wrap; gap: 10px; } .before { display: grid; gap: 10px; padding: 12px 14px; border: 1px solid var(--lb-line-strong); border-radius: 8px; background: var(--lb-surface); } .dots { padding-left: 1.4em; list-style: disc; overflow-wrap: anywhere; }
</style>
