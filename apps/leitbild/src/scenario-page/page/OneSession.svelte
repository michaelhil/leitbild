<script lang="ts">
  import { untrack } from 'svelte'
  import { type Answer, no } from '@leitbild/scenario'
  import type { Inside as From } from '@leitbild/view'
  import { type Views, addressWithLink, insideAddress, linkIn, norwayAddress, ofInside, readAddress, viewAddress, writeAddress } from './address.ts'
  import { type Holds, holdsLink, rolesHeld } from './account.ts'
  import AskPanel from './AskPanel.svelte'
  import { type Its, NOTHING, createAsking, offersAsking } from './asking.ts'
  import type { conversationsAt } from './conversations.ts'
  import { asksForInside } from './for-frames.ts'
  import Inside from './Inside.svelte'
  import LinkToSend from './LinkToSend.svelte'
  import NoPicture from './NoPicture.svelte'
  import OtherView from './OtherView.svelte'
  import { type Messages, inOwnTime, mineIn, opensIn, saidBy, take, waitsFor } from './messages.ts'
  import { type Rights, goesIn, hasInWords, looksAtRights } from './rights.ts'
  import Said from './Said.svelte'
  import { type RoleHere, forAnother, labelOf, rolesOf, toChoose, toLetInFor, whomInWords } from './scenarios.ts'
  import WhoIsIn from './WhoIsIn.svelte'
  import YourName from './YourName.svelte'

  /** One session: a role is taken here, then the view in the frame does the rest. This page draws nothing of the session itself. */
  const { messages, conversations, session, wants, view, views, norway, pictures, opens, opensAsk, named, me, isSignedIn, holds }: {
    readonly messages: Messages; readonly conversations: ReturnType<typeof conversationsAt>; readonly session: string
    /** The role the address names: whoever opens the address takes it. */
    readonly wants: string | undefined
    /** The view that shows. */
    readonly view: string; readonly views: Views; readonly norway: string | undefined; readonly named: (name: string) => void
    /** The page that draws the picture from inside a vehicle in a frame here; undefined: it is not let in. And the picture the address says. */
    readonly pictures: string | undefined; readonly opens: From | undefined
    /** Whether the address opens the panel "Ask". */
    readonly opensAsk: boolean
    /** Where this browser says what the person is called, if it can. */
    readonly me: string | undefined
    readonly isSignedIn: boolean
    /** What this tab holds: the link by which somebody came, for when they come back signed in. */
    readonly holds: Holds
  } = $props()
  let roles = $state.raw<readonly RoleHere[]>([]), mine = $state.raw<readonly string[]>([]), frame = $state<string>(), shown = $state(''), said = $state.raw<Answer>(), wrong = $state.raw<Answer>(), wait = $state<string>(), looked = $state(false), busy = $state(false), inner = $state<HTMLIFrameElement>()
  let inside = $state.raw(untrack(() => opens)), share = $state(50)
  /** Whether the assistant can be asked here, whether its panel is open, and what it shows. */
  let canAsk = $state(false), asks = $state(untrack(() => opensAsk)), rights = $state.raw<Rights>(), its = $state.raw<Its>(NOTHING), askButton = $state<HTMLButtonElement>()
  const asking = untrack(() => createAsking({
    conversations, session, now: Date.now, isAway: () => !asks || document.hidden, tell: now => { its = now },
    later: (milliseconds, does) => { const waits = setTimeout(does, milliseconds); return () => clearTimeout(waits) },
  }))

  const writes = (role: string): void => history.replaceState(null, '', writeAddress({ session, role, view, ...ofInside(inside), ...(asks ? { ask: true } : {}) }))
  /** The role the view is in now, so that a link opens the same. */
  const roleNow = (): string => readAddress(inner?.contentWindow?.location.search ?? '').role ?? shown

  const show = async (role: string): Promise<void> => {
    const address = viewAddress(view, session, role, pictures !== undefined)
    if ((await fetch(address, { method: 'HEAD' }).catch(() => undefined))?.ok !== true) { wrong = no('server', `The view ${view} is not to be had here now.`, 'Load this page again in a while.'); return }
    frame = address, shown = role
    writes(role)
  }
  /** Opens the picture, another one, or none. The address says it. */
  const looksFrom = (from: From | undefined): void => {
    inside = from
    writes(roleNow())
  }
  /** Opens or closes the panel. The frame of the session stays as it is, and an answer that is on its way goes on being made. */
  const asksNow = (open: boolean): void => {
    asks = open
    writes(roleNow())
    if (open) asking.opens(); else askButton?.focus()
  }
  const hears = (heard: MessageEvent): void => {
    const from = pictures === undefined ? undefined : asksForInside(heard, inner?.contentWindow, location.origin)
    if (from !== undefined) looksFrom(from)
  }
  /** Whether this person came by a link just now: then they are told what they may. */
  let isByLink = $state(false)
  const free = $derived(toChoose(roles).filter(role => role.take || role.full)), notHere = $derived(toChoose(roles).filter(role => !role.take && !role.full))
  /** The list is no open look: who may take what is looked at again after a refused "take", and when a link is made. */
  /** Why this person is out, where they are. They have no role any more, no link of theirs lets anybody in, and nothing that was said to them before holds still. */
  let out = $state<string>()
  const saysRights = (its: Rights | undefined, now: string | undefined): void => { rights = its, out = now; if (now !== undefined) said = undefined }
  const look = async () => {
    const [answer, own] = await Promise.all([messages.list({ do: 'look', session }), messages.list({ do: 'look' })])
    if (!answer.done) return { answer }
    const has = mineIn(own).sessions.find(each => each.name === session)
    // Not before the first look: that has the session go on, and only then the server says what each role needs.
    const told = looksAtRights(messages, `session/${session}`).then(it => (it === undefined || 'out' in it ? undefined : it)), found = await rolesOf(messages, answer, told, session)
    rights = await told
    roles = found, mine = has?.roles ?? [], looked = true
    return { answer, has }
  }
  const takes = async (role: string): Promise<void> => {
    busy = true
    said = await take(messages, session, role)
    busy = false
    if (said.done) return show(role)
    const { answer } = await look()
    if (answer.done) return
    // They may have been let out while they chose.
    const now = await looksAtRights(messages, `session/${session}`)
    if (now !== undefined && 'out' in now) saysRights(undefined, now.out)
  }
  const begin = async (): Promise<void> => {
    // Whoever comes by a link is let in first. It may be shut and they are in all the same: then the look says so.
    const link = linkIn(location.hash), went = link === undefined ? undefined : await goesIn(messages, `session/${session}`, link)
    if (link !== undefined) holdsLink(holds, session, link)
    const { answer, has } = await look()
    if (!answer.done) {
      const not = went?.done === false ? went : answer, opens = opensIn(not)
      if (opens === undefined) wrong = not
      else {
        // The page comes again by itself when the session opens.
        wait = `${inOwnTime(not.why)} Leave this page open: it goes in by itself.`
        setTimeout(() => location.reload(), waitsFor(opens, Date.now()))
      }
      looked = true
      return
    }
    isByLink = went?.done === true
    // Whoever left to sign in, or did not go through with it, has here again what they had.
    for (const role of rolesHeld(holds, session)) if (role !== wants && !has?.roles.includes(role)) await take(messages, session, role)
    void offersAsking(roles, conversations).then(can => { canAsk = can; if (can && asks) asking.opens() })
    if (has !== undefined) void messages.definition(has.scenario, session).then(definition => { if (definition !== undefined) named(labelOf(definition)) })
    if (wants !== undefined && has?.roles.includes(wants) !== true) return takes(wants)
    const role = wants ?? has?.roles[0]
    if (role !== undefined) await show(role)
  }
  $effect(() => { untrack(() => void begin()); return () => asking.goes() })

  /** The keys go to the session from the start, as where one drives by them, unless somebody writes or presses something on this page already. */
  const loaded = (): void => {
    went(inner?.contentWindow?.location.search ?? '')
    if (document.activeElement === null || document.activeElement === document.body) inner?.focus()
  }
  /** The view may go to another session, a copy, or to none: this page goes with it. */
  const went = (at: string): void => {
    const now = readAddress(at)
    if (now.session !== session) location.href = writeAddress(now.session === undefined ? {} : { session: now.session, ...(now.role === undefined ? {} : { role: now.role }), view })
  }
</script>

<svelte:window onmessage={hears} />
<svelte:document onvisibilitychange={() => { if (asks && !document.hidden) asking.shown() }} />
{#if frame !== undefined}
  <div class="shown">
    <div class="bar">
      {#if said?.done}<p role="status">{saidBy(said)} <button type="button" onclick={() => { said = undefined }}>Close</button></p>{/if}
      {#if inside !== undefined && pictures === undefined}<NoPicture closes={() => looksFrom(undefined)} />{/if}
      <!-- First of these, so that none of the others moves when it comes. -->
      {#if canAsk}<button type="button" aria-expanded={asks} bind:this={askButton} onclick={() => asksNow(!asks)}>Ask</button>{/if}
      {#if norway !== undefined && (rights === undefined || rights.open === true)}<a href={norwayAddress(norway, session, roles.find(({ name }) => name === shown) ?? { name: shown })} target="_blank" rel="noopener">Norway in 3D</a>{/if}
      <OtherView {session} {view} {views} role={shown} seenIn={() => inner?.contentWindow?.location.search} />
      <!-- The address alone lets nobody into a session that is not open: then a link is made under "Who is in". One that opens later says so to whoever comes early. -->
      {#if out === undefined && (rights === undefined || rights.open === true || typeof rights.open === 'object')}<LinkToSend {session} {view} roles={forAnother(roles, mine)} looks={look} />{/if}
      <WhoIsIn {messages} of={`session/${session}`} addressBy={(link, role) => addressWithLink(session, view, link, role)} roles={toLetInFor(roles)} {rights} changed={saysRights} {me} {isSignedIn} />
    </div>
    <div class="sides" class:two={inside !== undefined && pictures !== undefined} class:asks={canAsk && asks} style:--share={share / 100}>
      <iframe title="The session" src={frame} bind:this={inner} onload={loaded}></iframe>
      {#if inside !== undefined && pictures !== undefined}<Inside address={insideAddress(pictures, session, inside)} {share} sized={to => { share = to }} closes={() => looksFrom(undefined)} />{/if}
      {#if canAsk}<AskPanel {its} open={asks} says={asking.says} ends={asking.ends} closes={() => asksNow(false)} />{/if}
    </div>
  </div>
{:else}
  <main>
    {#if wrong !== undefined}<!-- Of one that is not there the server says how an AI goes on. A person goes on by the link below. -->
      <p class="wrong" role="alert">{#if wrong.done || wrong.because !== 'name'}<Said answer={wrong} />{:else}{wrong.why}{/if}</p><p><a href={writeAddress({})}>To the scenarios and your sessions</a></p>{/if}
    {#if said !== undefined && !said.done}<p class="wrong" role="alert"><Said answer={said} /></p>{/if}
    {#if out !== undefined}<p role="status">{out}</p><p><a href={writeAddress({})}>To the scenarios and your sessions</a></p>
    {:else if wait !== undefined}<p role="status">{wait}</p>
    {:else if !looked || busy}<p role="status">Opening the session …</p>
    {:else if wrong === undefined}
      <h1>{free.length > 0 ? 'Take a role' : 'This session has no role for you now'}</h1>
      {#if isByLink && rights !== undefined && !rights.inCharge}<p>This link lets you in: you may {hasInWords(rights.has)}.</p>{/if}
      {#if rights?.inCharge}<WhoIsIn {messages} of={`session/${session}`} addressBy={(link, role) => addressWithLink(session, view, link, role)} roles={toLetInFor(roles)} {rights} changed={saysRights} me={undefined} {isSignedIn} />{/if}
      {#if me !== undefined && free.length > 0}<YourName {me} inCharge={rights?.inCharge === true} changed={look} />{/if}
      <p class="quiet">A session is seen from a role. What it shows and what you may do in it follow from the role.</p>
      {#if free.length > 0}<ul>{#each free as role (role.name)}
        <li><div><b>{role.name}</b> <span class="quiet">for {whomInWords(role)}</span><p>{role.means}</p></div>
          {#if role.take}<button type="button" class="first" aria-label="Take {role.name}" onclick={() => takes(role.name)}>Take</button>{:else}<span class="quiet">full</span>{/if}</li>
      {/each}</ul>{/if}
      {#if notHere.length > 0}<h2>Not for you here</h2>
        <ul>{#each notHere as role (role.name)}<li><div><b>{role.name}</b> <span class="quiet">for {whomInWords(role)}</span><p>{role.means}</p></div></li>{/each}</ul>{/if}
    {/if}
  </main>
{/if}

<style>
  main { display: grid; align-content: start; gap: 14px; width: 100%; max-width: 760px; margin: 0 auto; padding: 32px 16px 48px; } ul { display: grid; gap: 10px; }
  li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); } li div { flex: 1 1 300px; overflow-wrap: anywhere; } li p { font-size: 14px; }
  .shown { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; } .sides { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); min-height: 0; } .two { grid-template-columns: minmax(0, 1fr) calc(100% * var(--share)); }
  .asks { grid-template-columns: minmax(0, 1fr) 380px; } .two.asks { grid-template-columns: minmax(0, 1fr) calc((100% - 380px) * var(--share)) 380px; }
  /* The view stays open behind the picture where there is room for one only. */
  @media (max-width: 1000px) {
    .two, .asks, .two.asks { grid-template-columns: minmax(0, 1fr); } .two > iframe { display: none; }
    /* The panel lies over the session, which keeps its size and is only not seen, nor reached with the keyboard. */
    .asks > iframe, .asks > :global(section) { grid-area: 1 / 1; visibility: hidden; }
  }
  iframe { width: 100%; height: 100%; border: 0; background: var(--lb-surface); }
  .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: end; gap: 6px 16px; padding: 4px 16px; border-bottom: 1px solid var(--lb-line); background: var(--lb-surface); font-size: 13px; } .bar p { flex: 1 1 320px; } .bar button { min-height: 28px; padding: 2px 10px; }
</style>
