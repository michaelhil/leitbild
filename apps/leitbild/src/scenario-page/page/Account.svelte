<script lang="ts">
  import { untrack } from 'svelte'
  import type { Answer } from '@leitbild/scenario'
  import { type Asks, type Here, type Holds, type Me, cameBackAs, deletesAll, goesOnAt, goesOnNoMore, hereInWords, holdsRoles, leavesRoles, sends, signInAt, whatIsHere } from './account.ts'
  import { writeAddress } from './address.ts'
  import { saidBy } from './messages.ts'
  import Said from './Said.svelte'
  import YourName from './YourName.svelte'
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
  const came = cameBackAs(location.hash), goesOn = untrack(() => goesOnAt(holds))
  let here = $state.raw<Here>(), wrong = $state.raw<Answer>(), busy = $state<string>(), told = $state<string>(), deletes = $state(false), isOut = $state(false), left = $state.raw<readonly string[]>([])
  const services = $derived(me?.['sign in with'] ?? []), isIn = $derived(me?.['signed in'] === true), has = $derived(here === undefined ? [] : hereInWords(here))

  $effect(() => untrack(() => {
    if (came !== undefined) {
      history.replaceState(null, '', writeAddress({ account: true }))
      tellsOthers()
      // Whoever is somebody other than the visitor of before is told so first: the session may be that visitor's, and then they cannot come into it.
      if (goesOn !== undefined) { goesOnNoMore(holds); if (came === 'new' || goesOn.byLink) { location.replace(goesOn.address); return } }
    }
    void looks()
  }))
  const looks = async (): Promise<void> => { const its = await whatIsHere(asks); if ('wrong' in its) wrong = its.wrong; else here = its, wrong = undefined }

  const goes = async (service: string, isNotMine: boolean): Promise<void> => {
    busy = 'You are taken there …'
    // Whoever comes back into the session may be another person than this visitor, and could not take a role that the visitor still has.
    const roles = (here?.own ?? []).filter(isSession).find(({ name }) => name === goesOn?.session)?.roles ?? []
    if (goesOn?.session !== undefined && roles.length > 0) { holdsRoles(holds, goesOn.session, roles); await leavesRoles(asks.messages, goesOn.session, roles) }
    location.href = signInAt(lettingIn, service, location.pathname, isNotMine)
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
    if (left.length > 0) return looks()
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
    <h2>Sign out</h2>
    <p>Everything of yours stays, for when you sign in again. AIs that you let in from this browser can do nothing more.</p>
    <p class="press"><button type="button" onclick={() => signsOut(false)}>Sign out here</button> <button type="button" onclick={() => signsOut(true)}>Sign out everywhere</button></p>
    {#if services.length === 0}<p class="wrong">Nobody can sign in here just now: if you sign out, you cannot come back until that works again.</p>{/if}
    <h2>Delete the account</h2>
    {#if left.length > 0}<div class="wrong" role="alert"><p>The account is still there, because this could not be done:</p><ul class="dots">{#each left as words, at (at)}<li>{words}</li>{/each}</ul></div>{/if}
    {#if !deletes}<p><button type="button" onclick={() => { deletes = true }}>Delete …</button></p>
    {:else}
      <p>Your name is taken away, you leave every role, your AIs too, and your talks with the assistant end. What you kept and the sessions that you alone are in charge of go into the bin, and from there for good after some days.
        A session that others are in charge of too stays. What you did in sessions of others stays written there, under a name made of chance; where somebody let you in by name, what you called yourself may stay beside it. This cannot be undone.</p>
      <p class="press"><button type="button" class="wrong" onclick={() => void isDeleted()}>Delete it for good</button> <button type="button" onclick={() => { deletes = false }}>Keep it</button></p>
    {/if}
  {:else if services.length === 0}<p>{me.broken ?? 'Nobody can sign in here.'}</p>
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
    {#if goesOn?.session !== undefined}<p><a href={goesOn.address}>Back to the session, without signing in</a></p>{/if}
    <p class="quiet">Of what {services.map(({ called }) => called).join(' or ')} says, this site keeps one number by which it knows you again: no name, no address, no picture. <a href={writeAddress({ privacy: true })}>What this site keeps</a></p>
  {/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 48px; } h2 { margin-top: 14px; }
  .press { display: flex; flex-wrap: wrap; gap: 10px; } .dots { padding-left: 1.4em; list-style: disc; overflow-wrap: anywhere; }
</style>
