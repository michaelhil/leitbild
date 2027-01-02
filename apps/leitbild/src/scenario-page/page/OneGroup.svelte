<script lang="ts">
  import { tick, untrack } from 'svelte'
  import type { Answer, Definition, ListedOwn } from '@leitbild/scenario'
  import { groupWithLink, linkIn, writeAddress } from './address.ts'
  import CopyText from './CopyText.svelte'
  import { type Group, type Invited, callsGroup, closesTo, fullGroup, inChargeOf, inviteInWords, invitedTo, looksAtGroup, memberInWords, openToGroup, thingsOf, whoDecides } from './groups.ts'
  import { agoInWords } from './in-words.ts'
  import { type Messages, asksBin, listIn } from './messages.ts'
  import { type Change, type Line, goesIn, isUsed, linkAgain, mayInWords, peopleInWords, rightsRequest, timeSent } from './rights.ts'
  import Said from './Said.svelte'
  import { definitionsOf } from './scenarios.ts'
  import { type Own, asOwn, isSession, newest } from './yours.ts'

  /** One group of people: what is open to it, and who is in it. Whoever opens a link of it is told which group it is, and joins it here. */
  const { messages, group, canSignIn, isSignedIn, leaves, named }: {
    readonly messages: Messages; readonly group: string
    readonly canSignIn: boolean; readonly isSignedIn: boolean
    /** Called before the page of the account is opened: whoever signs in comes back here. */
    readonly leaves: () => void
    readonly named: (name: string) => void
  } = $props()
  const link = untrack(() => linkIn(location.hash))
  let its = $state.raw<Group>(), invited = $state.raw<Invited>(), out = $state<string>(), looked = $state(false), now = $state(Date.now())
  let all = $state.raw<readonly ListedOwn[]>([]), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map())
  let busy = $state(false), said = $state.raw<Answer>(), made = $state<string>(), says = $state<HTMLElement>()
  let asked = $state.raw<{ readonly words: string; readonly yes: string; readonly does: () => Promise<Answer>; readonly goes?: true }>(), question = $state<HTMLElement>()
  let many = $state<number | null>(null), until = $state(''), called = $state<string>(), moved = $state<string>(), movedTo = $state('')
  const things = $derived(newest(all.map(one => asOwn(one, definitions)), all.length)), inCharge = $derived(its === undefined ? [] : inChargeOf(its)), isAlone = $derived(its?.inCharge === true && its.many === 1)

  const look = async (): Promise<void> => {
    const found = await looksAtGroup(messages, group)
    looked = true, now = Date.now()
    if (found === undefined) return
    // Whoever looks after the server sees a group they are not in, and can be invited to it as everybody else.
    if ('out' in found || (!found.isIn && link !== undefined)) {
      const by = link === undefined ? undefined : await invitedTo(messages, group, link)
      if (by !== undefined && 'people' in by) { its = undefined, invited = by, out = undefined; untrack(() => named(by.called)); return }
      if ('out' in found) { its = undefined, invited = undefined, out = by === undefined || by.done ? found.out : by.why; return }
    }
    its = found, out = undefined, invited = undefined
    untrack(() => named(found.called))
    // The link has done what it is for, and is not sent on with the address of this page.
    if (location.hash !== '' && found.isIn) history.replaceState(null, '', writeAddress({ group }))
    if (!found.isIn) return
    const answer = await thingsOf(messages, group)
    if (!answer.done) return
    const list = listIn<ListedOwn>(answer)
    definitions = await definitionsOf(messages, list.filter(isSession).map(({ scenario }) => scenario))
    all = list
  }
  const does = async (request: () => Promise<Answer>, goes?: true): Promise<void> => {
    busy = true, asked = undefined, made = undefined
    const answer = await request()
    if (answer.done && goes) { location.href = writeAddress({ mine: true }); return }
    said = answer
    made = answer.done ? (answer.tells as { readonly link?: string } | undefined)?.link : undefined
    await look()
    busy = false
    await tick()
    says?.focus()
  }
  const asks = async (words: string, yes: string, request: () => Promise<Answer>, goes?: true): Promise<void> => {
    said = undefined, asked = { words, yes, does: request, ...(goes ? { goes } : {}) }
    await tick()
    question?.focus()
  }
  const changes = (change: Change) => (): Promise<Answer> => rightsRequest(messages, fullGroup(group), change)
  const invites = (event: SubmitEvent): void => {
    event.preventDefault()
    const ends = timeSent(until)
    void does(changes({ action: 'let in', sent: { who: 'link', may: 'use', ...(many === null ? {} : { many }), ...(ends === undefined ? {} : { until: ends }) } }))
  }
  /** Another time until which those who came by a link are in the group. A link that was shut lets people in again with it. */
  const moves = (one: Line): void => {
    const ends = timeSent(movedTo)
    moved = undefined
    void does(changes({ action: 'let in', sent: { who: one.name, may: one.may, ...(one.many === undefined ? {} : { many: one.many }), ...(ends === undefined ? {} : { until: ends }) } }))
  }
  const secretOf = ({ name }: Line): string => name.slice('link '.length)
  const thingAt = (one: Own): string => writeAddress(isSession(one) ? { session: one.name } : { scenario: one.under })
  $effect(() => {
    void look()
    const again = setInterval(() => { if (!busy && !document.hidden && asked === undefined) void look() }, 20_000)
    return () => clearInterval(again)
  })
</script>

<main>
  {#if its === undefined && invited !== undefined}
    <h1>{invited.called}</h1>
    <p>You are invited to join this group. {invited.inCharge === undefined ? '' : `${invited.inCharge} is in charge. `}{peopleInWords(invited.people)} {invited.people === 1 ? 'is' : 'are'} in it.</p>
    <p class="quiet">In a group you can use what others share with it. Whoever is in charge sees what you call yourself; the others see only how many you are.</p>
    {#if said !== undefined && !said.done}<p class="wrong" role="alert"><Said answer={said} /></p>{/if}
    {#if canSignIn && !isSignedIn}<p>Signed in here before, or want to use the group from other devices too? <a href={writeAddress({ account: true })} onclick={leaves}>Sign in first</a>. Without that, only this browser is in the group.</p>{/if}
    <div><button type="button" class="first" disabled={busy} onclick={() => does(() => goesIn(messages, fullGroup(group), link!))}>Join</button></div>
  {:else if its === undefined}
    <p role={out === undefined ? 'status' : 'alert'}>{out ?? (looked ? 'The server does not answer now. This page tries again by itself.' : 'Looking …')}</p>
    {#if out !== undefined}<p><a href={writeAddress({ mine: true })}>To your groups</a></p>{/if}
  {:else}{@const rights = its}
    <h1>{rights.called}</h1>
    <p>{peopleInWords(rights.many)} in this group. {rights.inCharge ? inCharge.length === 1 ? 'You are in charge.' : `You are in charge, with ${inCharge.filter(({ isYou }) => !isYou).map(one => one.called).join(', ')}.` : whoDecides(rights)}</p>
    {#if said !== undefined}<p role="status" tabindex="-1" class:wrong={!said.done} bind:this={says}><Said answer={said} /></p>{/if}
    {#if asked !== undefined}{@const ask = asked}<div class="asked" role="group" tabindex="-1" aria-label="Before this is done" bind:this={question}><p>{ask.words}</p><button type="button" disabled={busy} onclick={() => does(ask.does, ask.goes)}>{ask.yes}</button> <button type="button" onclick={() => { asked = undefined }}>Not now</button></div>{/if}

    {#if rights.isIn}<section aria-labelledby="open">
      <h2 id="open">Shared with this group</h2>
      <ul>{#each things as one (one.under)}
        <li><div class="what"><a href={thingAt(one)}>{one.called}</a> <span class="is">{isSession(one) ? 'session' : 'scenario'}</span>
          <p class="quiet">{[...(one.means === undefined ? [] : [one.means]), `you may ${mayInWords(one.may ?? 'use', isSession(one) ? undefined : true)}`, ...openToGroup(one), ...(one.whose === undefined ? [] : [`from ${one.whose.called ?? 'somebody who gives no name'}`]), `${isSession(one) ? 'used' : 'kept'} ${agoInWords(one.last, now)}`].join(' · ')}</p></div>
          {#if rights.inCharge}<button type="button" disabled={busy} onclick={() => asks(`“${one.called}” is then open to this group no more. Whoever can use it by this group alone is out at once.`, 'Take it off', () => closesTo(messages, one, group))}>Take off …<span class="hidden"> {one.called}</span></button>{/if}</li>
      {:else}<li>Nothing yet. To share a session, open it and choose this group under “Who is in”. To share something you kept, open it from “Yours” and choose the group under “Who can use it”.</li>{/each}</ul>
    </section>{/if}

    <section aria-labelledby="members">
      <h2 id="members">Members</h2>
      {#if rights.looksAfter}<p>{rights.isIn ? '' : 'You are not in this group. '}You look after this server, so you can put somebody in charge who is in it already, where nobody is left who is. Be sure first that it is the right person: names are what people call themselves.</p>{/if}
      {#if rights.inCharge || rights.looksAfter}
        <ul>{#each rights.people as one (one.name)}
          <li><div class="what"><b>{one.called}</b>{one.isYou && one.called !== 'You' ? ' (you)' : ''}<p class="quiet">{memberInWords(one)}</p></div>
            {#if one.word !== 'in charge'}<button type="button" disabled={busy} onclick={() => asks(`${one.called} can then invite and remove people, you too, and lay the group in the bin.`, 'Put in charge', changes({ action: 'let in', sent: { who: `person ${one.name}`, may: 'in charge' } }))}>Put in charge …<span class="hidden"> {one.called}</span></button>{/if}
            {#if rights.inCharge && !one.isYou}<button type="button" disabled={busy} onclick={() => asks(`${one.called} is out at once, and cannot use what is shared with this group alone. All links to join are shut too, or they could come back. Everybody else stays.`, 'Remove', changes({ action: 'let out', sent: { who: `person ${one.name}` } }))}>Remove …<span class="hidden"> {one.called}</span></button>{/if}</li>
        {/each}</ul>
        {#if rights.people.length > 1 && !rights.looksAfter}<p class="quiet">Names are what people call themselves. Nobody has checked them.{inCharge.length === 1 ? ' Only you are in charge: put a second person in charge, in case you are away.' : ''}</p>{/if}
      {:else}<p class="quiet">Only whoever is in charge sees who is in it.</p>{/if}
      {#if rights.inCharge}
        <h3>Invite people</h3>
        <form onsubmit={invites}>
          <label>At most <input type="number" min="1" step="1" placeholder="any number" bind:value={many} /></label><label>They are in the group until <input type="datetime-local" bind:value={until} /></label>
          <button class="first" disabled={busy}>Make an invite link</button>
        </form>
        {#if rights.links.length > 0}<ul>{#each rights.links as one (one.name)}{@const back = linkAgain(one, now)}
          <li><div class="wide"><p>{inviteInWords(one, now)}</p>{#if isUsed(one, now)}<CopyText label={secretOf(one) === made ? 'The new link: send it to them' : 'Link'} text={new URL(groupWithLink(group, secretOf(one)), location.href).href} />{/if}</div>
            {#if isUsed(one, now)}<button type="button" disabled={busy} onclick={() => does(changes({ action: 'let out', sent: { who: one.name, stay: true } }))}>Shut this link</button>{/if}
            {#if back !== undefined}<button type="button" disabled={busy} onclick={() => does(changes({ action: 'let in', sent: back }))}>Open it again</button>{/if}
            {#if moved === one.name}<form onsubmit={event => { event.preventDefault(); moves(one) }}><label>They are in the group until (empty: without end) <input type="datetime-local" bind:value={movedTo} /></label><button disabled={busy}>{one.closed ? 'Set, and open the link again' : 'Set'}</button> <button type="button" onclick={() => { moved = undefined }}>Not now</button></form>
            {:else}<button type="button" disabled={busy} onclick={() => { moved = one.name, movedTo = '' }}>Until when …</button>{/if}
            <button type="button" disabled={busy} onclick={() => asks(`The link is gone for good, and whoever joined by it alone is out of the group: ${peopleInWords(one.came ?? 0)}. To keep them, shut the link instead.`, 'Take it away', changes({ action: 'let out', sent: { who: one.name } }))}>Take it away …</button></li>
        {/each}</ul>{/if}
      {/if}
    </section>

    {#if rights.isIn}<section aria-labelledby="itself">
      <h2 id="itself">The group itself</h2>
      {#if rights.inCharge}<form onsubmit={event => { event.preventDefault(); const is = (called ?? rights.called).trim(); void does(() => callsGroup(messages, group, is)) }}>
        <label>Name <input type="text" required maxlength="60" value={called ?? rights.called} oninput={event => { called = event.currentTarget.value }} /></label><button disabled={busy || (called ?? rights.called).trim() === rights.called}>Rename</button>
      </form>{/if}
      <div class="press">
        {#if !isAlone}<button type="button" disabled={busy} onclick={() => asks(`You leave “${rights.called}”, and cannot use what is shared with it alone. To come back, you need a link.`, 'Leave', changes({ action: 'let out', sent: { who: `person ${rights.you}` } }), true)}>Leave the group …</button>{/if}
        {#if rights.inCharge}<button type="button" disabled={busy} onclick={() => asks(`Nobody is in the group then, and what is shared with it alone is closed to them. ${rights.many > 1 ? `${peopleInWords(rights.many)} are in it now. ` : ''}From the bin you can bring it back as it was.`, 'Into the bin', () => asksBin(messages, fullGroup(group), 'take out'), true)}>Into the bin …</button>{/if}
      </div>
    </section>{/if}
  {/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 18px; width: 100%; max-width: 860px; margin: 0 auto; padding: 32px 16px 48px; } section { display: grid; gap: 10px; }
  ul { display: grid; gap: 6px; } li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 10px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); overflow-wrap: anywhere; } .what { flex: 1 1 260px; min-width: 0; } .what a { font-weight: 600; } .wide { flex: 1 1 100%; display: grid; gap: 6px; } li p { font-size: 13px; }
  .is { padding: 1px 8px; border-radius: 99px; background: var(--lb-canvas); font-size: 12px; } .asked { padding: 12px 16px; border: 1px solid var(--lb-line-strong); border-radius: 12px; background: var(--lb-surface); } .asked p { margin-bottom: 8px; }
  form, .press { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; } form label { display: grid; gap: 4px; flex: 0 1 260px; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
