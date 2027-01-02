<script lang="ts">
  import { tick } from 'svelte'
  import type { Answer, ListedOwn } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import CopyText from './CopyText.svelte'
  import { groupsOf } from './groups.ts'
  import type { Messages } from './messages.ts'
  import { type Change, type Kept, type Line, type Rights, choicesOf, chosenOf, groupCalled, groupSentence, hasInWords, isUsed, lineInWords, linkAgain, looksAtRights, openAgain, openInWords, peopleInWords, personInWords, questionOf, rightsRequest, sentenceOf, timeSent } from './rights.ts'
  import Said from './Said.svelte'
  import YourName from './YourName.svelte'

  /** Who may come into this session, or use what somebody kept, and what they may. Whoever is in charge changes it here; anybody else sees what they may, and whom to turn to. */
  const { messages, of, addressBy, roles, rights, changed, me, isSignedIn, kept }: {
    readonly messages: Messages
    /** The full name of what it is about; and the address by which somebody comes with a link, and with the role it is for. */
    readonly of: string; readonly addressBy: (link: string, role?: string) => string
    /** The roles that a person can be let in for. */
    readonly roles: readonly string[]
    readonly rights: Rights | undefined
    /** `out`: this person is in the session no more, and why. */
    readonly changed: (rights: Rights | undefined, out: string | undefined) => void
    /** Where this browser says what the person is called. Undefined: this page cannot, as in a frame of another site, or it is said elsewhere on it. */
    readonly me: string | undefined
    /** Then this person is the same one in any browser. */
    readonly isSignedIn: boolean
    /** It is something that was kept. Left out: a session. */
    readonly kept?: Kept
  } = $props()
  let open = $state(false), looked = $state(false), out = $state<string>(), busy = $state(false), said = $state.raw<Answer>(), made = $state<string>()
  /** A change that does more to people than its button says, and the words in which that is asked. */
  let asked = $state.raw<{ readonly change: Change; readonly words: string; readonly yes: string }>(), question = $state<HTMLElement>()
  /** `group` and a name: everybody who is in that group. */
  let whom = $state('link'), groups = $state.raw<readonly ListedOwn[]>([]), picked = $state<string>(), many = $state<number | null>(null), from = $state(''), until = $state('')
  /** The time of the last look: what is over by then is said to be over. */
  const now = $derived((void rights, Date.now()))
  const inCharge = $derived((rights?.people ?? []).filter(({ word }) => word === 'in charge')), again = $derived(rights === undefined ? undefined : openAgain(rights, now))
  const isKept = $derived(kept !== undefined), toGroup = $derived(groups.find(({ name }) => whom === `group ${name.slice('group/'.length)}`)), counts = $derived(toGroup === undefined && (!isKept || whom === 'link'))
  const choices = $derived(choicesOf(rights ?? { needs: {} }, roles)), may = $derived(chosenOf(choices, picked))

  const look = async (): Promise<void> => {
    const its = await looksAtRights(messages, of)
    out = its !== undefined && 'out' in its ? its.out : undefined
    changed(its === undefined || 'out' in its ? undefined : its, out)
    looked = true
  }
  const sends = async (change: Change): Promise<void> => {
    busy = true
    asked = undefined
    said = await rightsRequest(messages, of, change)
    made = said.done ? (said.tells as { readonly link?: string } | undefined)?.link : undefined
    await look()
    busy = false
  }
  /** Every change is tried first: the server then says whom it puts out. Where it does more than its button says, that is asked; else it is sent at once. */
  const changes = async (change: Change): Promise<void> => {
    if (rights === undefined) return
    busy = true
    asked = undefined
    const tried = await rightsRequest(messages, of, change, true), its = questionOf(rights, change, tried, kept)
    busy = false
    if (!tried.done) said = tried
    else if (its === undefined) await sends(change)
    else {
      said = undefined
      asked = { change, ...its }
      // It stands at the top, and the button that was pressed may be far below.
      await tick()
      question?.focus()
    }
  }
  const letsIn = (event: SubmitEvent): void => {
    event.preventDefault()
    const begins = timeSent(from), ends = timeSent(until)
    void changes({ action: 'let in', sent: { who: whom, may, ...(many === null || !counts ? {} : { many }), ...(begins === undefined ? {} : { from: begins }), ...(ends === undefined ? {} : { until: ends }) } })
  }
  const secretOf = ({ name }: Line): string => name.slice('link '.length)
  const addressOf = (link: Line): string => new URL(addressBy(secretOf(link), link.may.startsWith('/') ? link.may : undefined), location.href).href
  $effect(() => {
    if (!open) return
    void look()
    void groupsOf(messages).then(all => { groups = all })
    const again = setInterval(() => { if (!busy && !document.hidden) void look() }, 10_000)
    return () => clearInterval(again)
  })
</script>

{#snippet onlyLetIn()}<button type="button" disabled={busy} onclick={() => changes({ action: 'let out', sent: { who: 'everybody' } })}>Only those I let in</button>{/snippet}

<details bind:open class:inline={isKept}>
  <summary>{isKept ? 'Who can use it' : 'Who is in'}{#if rights !== undefined}<span class="quiet">{' · '}{openInWords(rights, now)}</span>{/if}</summary>
  <div class="panel">
    {#if said !== undefined}<p role="status" class:wrong={!said.done}><Said answer={said} /></p>{/if}
    {#if asked !== undefined}{@const { change, words, yes } = asked}
      <div role="group" tabindex="-1" aria-label="Before this is done" bind:this={question}><p>{words}</p><button type="button" disabled={busy} onclick={() => sends(change)}>{yes}</button> <button type="button" onclick={() => { asked = undefined }}>Not now</button></div>
    {/if}
    {#if out !== undefined}<p role="status">{out}</p>
    {:else if rights === undefined}<p role="status">{looked ? 'The server does not answer now. This page tries again by itself.' : 'Looking …'}</p>
    {:else if !rights.inCharge}
      <p>You may {hasInWords(rights.has, rights.kept)}.</p>
      <p>{inCharge.map(one => one.called).join(', ')} {inCharge.length === 1 ? 'decides' : 'decide'} {isKept ? 'who can use it' : 'who comes in'}. {rights.open === true ? `Everybody with the address can ${isKept ? 'use it' : 'come in'}.` : 'The address alone lets nobody in now.'}</p>
      {#if me !== undefined}<YourName {me} inCharge={false} changed={look} />{/if}
    {:else}
      <h3>{isKept ? 'Who can use it' : 'Who can come in'}</h3>
      {#each rights.everybody as line, at (at)}<p>{sentenceOf(line, now)}</p>{:else}<p>{isKept && rights.people.length < 2 && rights.links.length === 0 && rights.groups.length === 0 ? 'Only you have it.' : 'Only those you let in.'}</p>{/each}
      <p class="quiet">{#if isKept}All versions under this name go together. What somebody started or copied is theirs, and stays when you take it back.{:else}Whoever comes in can read everything this session is made of, also what their role does not see: a fault that is still to come, for example.{/if}</p>
      <p class="press">
        {#if rights.everybody.length > 0}{@render onlyLetIn()}{/if}
        {#if again !== undefined}<button type="button" disabled={busy} onclick={() => changes({ action: 'let in', sent: again })}>Let everybody with the address {lineInWords({ ...again, ...(isKept ? { kept: true } : {}) })}</button>{/if}
        {#if [...rights.everybody, ...rights.links].some(line => isUsed(line, now))}<button type="button" disabled={busy} onclick={() => changes({ action: 'nobody new' })}>Nobody new</button>{/if}
      </p>

      {#if rights.groups.length > 0}<h3>Groups</h3>
      <ul>{#each rights.groups as line (`${line.name} ${line.may} ${line.of ?? ''}`)}{@const name = line.name.slice('group '.length)}
        <li><p>{groupSentence(line, now)}{#if line.people !== undefined}{' '}<a href={writeAddress({ group: name })}>To the group</a>{/if}</p>
          <button type="button" disabled={busy} onclick={() => changes({ action: 'let out', sent: { who: line.name } })}>Stop sharing …<span class="hidden"> with {groupCalled(line)}</span></button></li>
      {/each}</ul>{/if}

      <h3>People</h3>
      <ul>{#each rights.people as one (one.name)}
        <li><div><b>{one.called}</b>{one.isYou && one.called !== 'You' ? ' (you)' : ''}{#if one.has.length > 0}<span class="quiet">{' · '}in {one.has.join(', ')} now</span>{/if}
          <p class="quiet">{personInWords(one)}</p></div>
          {#if (!one.isYou || inCharge.length > 1) && !(isKept && one.name === of.split('/')[1])}<div class="press">
            <label class="hidden" for="may {one.name}">What {one.called} may</label>
            <select id="may {one.name}" value="" disabled={busy} onchange={event => { const now = event.currentTarget.value; event.currentTarget.value = ''; if (now !== '') void changes({ action: 'let in', sent: { who: `person ${one.name}`, may: now } }) }}>
              <option value="">{one.isYou ? 'Let yourself …' : 'Let them …'}</option>{#each choices as each (each.may)}<option value={each.may} disabled={each.not === true}>{each.words}</option>{/each}
              {#if one.word !== 'in charge'}<option value="in charge">be in charge ({isKept ? 'lets people in and out, lays it in the bin' : 'takes any role, lets people in and out, ends the session'})</option>{/if}
            </select>
            <button type="button" disabled={busy} onclick={() => changes({ action: 'let out', sent: { who: `person ${one.name}` } })}>{one.isYou ? 'Leave …' : 'Let out …'}</button></div>{/if}</li>
      {/each}</ul>
      {#if rights.people.length > 1}<p class="quiet">Names are what people call themselves. Nobody has checked them.</p>
        {#if inCharge.length === 1 && !isSignedIn && !isKept}<p class="quiet">Only you are in charge. If you lose this browser, nobody is: put a second person in charge.</p>{/if}{/if}
      {#if me !== undefined}<YourName {me} inCharge changed={look} />{/if}

      <h3>Let more people in</h3>
      <form onsubmit={letsIn}>
        <label>Who <select bind:value={whom}><option value="link">whoever has a new link</option><option value="everybody">everybody with the address</option>{#each groups as one (one.name)}<option value="group {one.name.slice('group/'.length)}">everybody in “{one.called}”</option>{/each}</select></label>
        <label>They may <select value={may} onchange={event => { picked = event.currentTarget.value }}>{#each choices as each (each.may)}<option value={each.may} disabled={each.not === true}>{each.words}</option>{/each}</select></label>
        {#if counts}<label>At most <input type="number" min="1" step="1" placeholder="any number" bind:value={many} /></label>{/if}
        <label>It opens at <input type="datetime-local" bind:value={from} /></label><label>{isKept ? 'Until' : 'They may stay until'} <input type="datetime-local" bind:value={until} /></label>
        {#if many !== null && counts}<p class="quiet">Browsers are counted: whoever comes with a phone and a computer counts twice.</p>{/if}
        {#if until !== ''}<p class="quiet">{isKept ? 'Then whoever came this way can use it no more.' : 'Then everybody who came this way is out.'}</p>{/if}
        {#if toGroup !== undefined}<p class="quiet">{peopleInWords(toGroup.people ?? 0)} now, and whoever joins later. It then stands on the page of the group, for all of them.</p>{/if}
        {#if whom === 'link' && rights.open === true}<p class="quiet">Everybody with the address can {isKept ? 'use it' : 'come in'} anyway. To let in only those with a link, first press {@render onlyLetIn()}</p>{/if}
        <button class="first" disabled={busy}>{whom === 'link' ? 'Make the link' : toGroup !== undefined ? `Share with “${toGroup.called}”` : 'Open it'}</button>
      </form>
      {#if rights.links.length > 0}<ul>{#each rights.links as link (link.name)}{@const back = linkAgain(link, now)}
        <li><div class="wide"><p>{sentenceOf(link, now)}</p>{#if isUsed(link, now)}<CopyText label={secretOf(link) === made ? 'The new link' : 'Link'} text={addressOf(link)} />{/if}</div>
          <div class="press">{#if isUsed(link, now)}<button type="button" disabled={busy} onclick={() => changes({ action: 'let out', sent: { who: link.name, stay: true } })}>Shut this link</button>{/if}
            {#if back !== undefined}<button type="button" disabled={busy} onclick={() => changes({ action: 'let in', sent: back })}>Open it again</button>{/if}
            <button type="button" disabled={busy} onclick={() => changes({ action: 'let out', sent: { who: link.name } })}>Take it away …</button></div></li>
      {/each}</ul>{/if}
    {/if}
  </div>
</details>

<style>
  details { position: relative; } summary { padding: 4px 8px; cursor: pointer; }
  /* One column, never wider than the panel: the words of a choice may be longer than it. */
  .panel { position: absolute; z-index: 2; right: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; width: min(560px, 94vw); max-height: 75vh; overflow: auto; padding: 14px; border: 1px solid var(--lb-line-strong); border-radius: 10px; background: var(--lb-surface); box-shadow: 0 10px 28px rgb(20 32 25 / .18); }
  form, .press, [role=group] { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; } form label { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; flex: 1 1 150px; } form label:has(select) { flex-basis: 220px; } .press { min-width: 0; max-width: 100%; } form p, [role=group] p { flex: 1 1 100%; }
  /* On a page of its own it stands in the page, and over nothing. */
  .inline { border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); } .inline summary { padding: 10px 14px; } .inline .panel { position: static; width: auto; max-height: none; border: 0; border-top: 1px solid var(--lb-line); border-radius: 0 0 12px 12px; box-shadow: none; }
  ul { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; } li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 0; border-top: 1px solid var(--lb-line); overflow-wrap: anywhere; } .wide { flex: 1 1 100%; display: grid; gap: 6px; } select, input { width: 100%; min-width: 0; } .press select { flex: 1 1 200px; width: auto; }
  .hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
