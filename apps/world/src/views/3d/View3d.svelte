<script lang="ts">
  import { untrack } from 'svelte'
  import { type Answer, type Definition, type SessionForm, scenarioOf, timeInWords } from '@leitbild/scenario'
  import { AWAY, type Client, type Held, type InSession, type Screen, type Watch, asSentence, mineIn, ofThisProgram, placeOf, saidBy, seenIn, untilAnswered } from '@leitbild/view'
  import { addressOf, themeHere } from '../scenario/address.ts'
  import { LOOKS_AGAIN, hearsEarlier } from '../scenario/back.ts'
  import type { MapGround } from '../scenario/ground.ts'
  import { type Role, holdersOf, rolesFrom } from '../scenario/holders.ts'
  import Roles from '../scenario/Roles.svelte'
  import { calledIn, definitionOf, roleFor, seenBy } from '../scenario/shown.ts'
  import { followed, isLonLat } from '../visuals.ts'
  import { goalInWords, goalOf, markOf } from './goal.ts'
  import { KEYS, type Hands, createHandle, createHands, handleOf, offersOf, orderOf, pedalsOf, sentBy } from './hands.ts'
  import { type Picture, createPicture } from './picture.ts'
  import { type Drawn, createShown, notDrawn, toGoAlong } from './shown.ts'
  import { type Eye, bodyOf, eyeOver, inLink, onCard, opensFor, seatOf, visual3d } from './visual.ts'

  /** One session of any scenario, seen from near by: what the roles see and has a body, and one of them that the eye goes along with. */
  const { client, session, from: asked, component, ground, screen }: { /** The screen of another site it stands on: then it shows the picture alone, and that screen says what is wrong. */ readonly screen: Screen | undefined; readonly client: Client; readonly session: InSession; readonly from: readonly string[]; /** The component the address says: the eye goes along with it. */ readonly component: string | undefined; readonly ground: MapGround } = $props()
  type Along = { readonly name: string; readonly eye: Eye }
  let roles = $state.raw<readonly Role[]>([]), watches = $state.raw<readonly Watch[]>([]), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map()), told = $state(0)
  let said = $state.raw<Answer>(), wrong = $state<string>(), place = $state<HTMLElement>(), along = $state.raw<Along>(), about = $state.raw<SessionForm>(), down = $state.raw<ReadonlySet<string>>(new Set())
  let picture: Picture | undefined, away = $state(false), isOver = false
  const shown = createShown()

  const all = $derived((void told, seenBy(watches))), time = $derived((void told, Math.max(0, ...watches.map(watch => watch.time)))), broken = $derived((void told, watches.find(watch => watch.is === 'broken')))
  const near = $derived(all.get(along?.name ?? '')), nearOf = $derived(definitionOf(near, definitions)), visual = $derived(visual3d(nearOf)), says = $derived(near === undefined || visual === undefined ? {} : followed(visual, near))
  /** The seat of what the eye goes along with, where it has one; and where the eye is now: which way the seat looks may change on the way. */
  const seat = $derived(near === undefined ? undefined : seatOf(visual, near)), goes = $derived(along?.eye.seated === true && seat !== undefined ? { name: along.name, eye: seat } : along)
  /** Where that is going, if its visual shows it: a mark stands there. */
  const goal = $derived(goalOf(visual, near)), nearAt = $derived(near === undefined ? undefined : placeOf(near))
  const withMark = (all: readonly Drawn[]): readonly Drawn[] => { const from = goal && all.find(({ name }) => name === goes?.name)?.place; return goal === undefined || from === undefined ? all : [...all, markOf(from, goal)] }
  /** The role the hands request from: one inside what the eye goes along with, as a cab is. */
  const handsFrom = $derived.by(() => { void told; const from = near === undefined || typeof visual?.action !== 'string' ? undefined : roleFor(watches, near.name, visual.action); return from !== undefined && near?.contains.includes(from) === true ? from : undefined })
  const others = $derived(toGoAlong(all, definitions)), missing = $derived(notDrawn(all, definitions))

  const learning = new Set<string>()
  const learn = (of: string | undefined): void => {
    if (of === undefined || learning.has(of)) return
    learning.add(of)
    void client.definition(of).then(definition => { if (definition === undefined) { learning.delete(of); return } definitions = new Map(definitions).set(of, definition); shown.learn(definitions) })
  }
  const hear = (watch: Watch): void => {
    const seen = seenBy(watches)
    for (const { of } of seen.values()) learn(of)
    shown.hear(seen, definitions, watch.time, performance.now() / 1000)
    told += 1
  }
  /** The role this view was opened from last: the address says that one alone. */
  let openedFrom: string | undefined
  const readdress = (): void => history.replaceState(null, '', addressOf(session.name, inLink(openedFrom, watches.map(({ from }) => from)), themeHere()))
  /** Every role is told the day and the time at "/" (58). */
  const lookAround = async (from: string): Promise<void> => { about = seenIn(await session.look(from, { component: '/' }))?.session ?? about }
  const watch = async (from: string, opens: boolean): Promise<Answer> => {
    let one: Watch | undefined
    const answer = await session.watch(from, () => {
      if (one === undefined) return
      // The role was let go or left, or the session has ended.
      if (one.is === 'over') { const { why } = one; watches = watches.filter(each => each !== one); if (why !== undefined) said = { done: true, told: why }; readdress() }
      hear(one)
    })
    if ('done' in answer) return said = answer
    one = answer
    watches = [...watches.filter(each => each.from !== from), answer]
    if (opens) openedFrom = from
    hear(answer), readdress()
    await lookAround(from)
    if (opens) await opensFrom(from, answer)
    return { done: true }
  }
  /** The visual of a role, or of what it is in, says how this view opens from it (111). */
  const opensFrom = async (from: string, { components }: Watch): Promise<void> => {
    const visualOf = async (held: Held | undefined) => (held?.of === undefined ? undefined : visual3d(await client.definition(held.of)))
    const role = components.get(from), within = components.get(scenarioOf(from) ?? ''), opens = opensFor(role, await visualOf(role), within, await visualOf(within))
    if (opens === undefined) return
    if ('eye' in opens) along = { name: within!.name, eye: opens.eye }
    else along = undefined, picture?.opensAt(opens.at)
  }
  const take = async (role: string, opens = true): Promise<Answer> => { const answer = said = await session.request(undefined, role, 'take'); if (answer.done) return watch(role, opens); await list(); return answer }
  const leave = async (role: string): Promise<void> => {
    const answer = await session.request(undefined, role, 'leave')
    if (answer.done) { watches.find(each => each.from === role)?.close(); watches = watches.filter(each => each.from !== role); readdress() }
    said = answer
  }
  /** The list of the roles is no open look: it is looked at again when it is shown, and after a "take" that was refused. */
  const list = async (): Promise<Answer> => {
    const answer = await session.roles()
    if (answer.done) roles = rolesFrom(answer)
    for (const { of } of roles) learn(of)
    return answer
  }
  /** All of it is done again where the server is away: a role that is watched already is left as it is. */
  const tryToBegin = async (): Promise<Answer> => {
    const answer = await list(), its = answer.done ? await client.mine() : answer, isAway = (one: Answer): boolean => !one.done && one.because === 'server'
    if (!answer.done || isAway(its)) return its
    const has = mineIn(its).sessions.find(each => each.name === session.name)?.roles ?? [], first = asked[0] ?? has.at(-1)
    for (const role of new Set([...has, ...asked])) if (!watches.some(each => each.from === role)) { const came = await (has.includes(role) ? watch : take)(role, role === first); if (isAway(came)) return came }
    return answer
  }
  const begin = async (): Promise<void> => {
    const answer = await untilAnswered(tryToBegin, { wait: ofThisProgram.wait, isOver: () => isOver, away: is => { away = is; if (said?.done === false && said.because === 'server') said = undefined } })
    if (isOver) return
    if (!answer.done) { wrong = saidBy(answer); return }
    if (component !== undefined) await opensAt(component)
  }
  /** Along with a component that has a body; from a role, as from any other. */
  const opensAt = async (name: string): Promise<void> => {
    const watch = watches.find(({ components }) => components.has(name)), held = watch?.components.get(name)
    if (watch === undefined || held === undefined) { wrong = `None of your roles sees ${name}.`; return }
    if (held.role !== undefined) return opensFrom(name, watch)
    const definition = held.of === undefined ? undefined : await client.definition(held.of)
    const body = bodyOf(visual3d(definition), held)
    if (body !== undefined) along = { name, eye: eyeOver(body) }
  }

  $effect(() => { void begin(); return () => { isOver = true; for (const each of watches) each.close() } })
  // Looked at again when an earlier time is told, since the session may be of another day then, and once a minute.
  const earlier = hearsEarlier(), again = (): void => { const from = untrack(() => watches[0]?.from); if (from !== undefined) void lookAround(from) }
  $effect(() => { if (earlier(watches.length === 0 ? undefined : time) !== undefined) again() })
  $effect(() => { const every = setInterval(again, LOOKS_AGAIN); return () => clearInterval(every) })
  $effect(() => {
    if (place === undefined) return
    const made = createPicture({ element: place, style: ground.style, wrong: why => { wrong = why }, drawn: now => ({ all: withMark(shown.at(now)), along: goes }), rate: () => screen?.rate, first: () => { drawn = true } })
    picture = made
    return () => { picture = undefined; made.end() }
  })
  // Names alone: what the component tells changes ten times a second, and must not take the hands off it.
  const nearName = $derived(near?.name), steers = $derived(visual?.action)
  const specs = $derived(typeof steers === 'string' ? nearOf?.actions?.[steers]?.with : undefined), pedals = $derived(handsFrom === undefined ? [] : pedalsOf(visual))
  /** A hand that stays has the keys where the visual names no other. */
  const handle = $derived(handsFrom === undefined || pedals.length > 0 ? undefined : handleOf(visual, specs)), stands = $derived(typeof says.handle === 'number' ? says.handle : undefined)
  const offers = $derived(near === undefined || handsFrom === undefined ? [] : offersOf(near.name, watches.find(({ from }) => from === handsFrom)?.components ?? new Map(), definitions))
  const asks = async (component: string, action: string): Promise<void> => { said = await session.request(handsFrom, component, action) }
  let hands: Hands | undefined, puts: ReturnType<typeof createHandle> | undefined
  $effect(() => {
    const name = nearName, action = steers, from = handsFrom, says = visual, takes = specs, stays = handle
    if (name === undefined || typeof action !== 'string' || from === undefined) return
    if (stays !== undefined) {
      puts = createHandle(stays, sent => session.request(from, name, action, sent), answer => { letsGo(); said = answer })
      return () => { letsGo(); puts = undefined }
    }
    if (pedals.length === 0) return
    const now = createHands(order => sentBy(order, says, takes), (sent, hears) => session.hold(from, name, action, sent, hears), answer => { said = answer })
    hands = now
    return () => { now.off(); hands = undefined }
  })
  /** ms: how long a key is held before the handle goes on by itself, and from one step to the next. */
  const HELD = 500, EACH = 250
  let holds: { readonly key: string; readonly timer: ReturnType<typeof setTimeout> } | undefined
  const letsGo = (key?: string): void => { if (holds !== undefined && (key === undefined || holds.key === key)) { clearTimeout(holds.timer); holds = undefined } }
  const goesOn = (key: string, by: number, after: number): void => { holds = { key, timer: setTimeout(() => { if (puts?.(by, stands, true) === true) goesOn(key, by, EACH); else holds = undefined }, after) } }
  /** A key of a hand that the visual names: the stop key is none where it names no brake. */
  const hasHand = (key: string): boolean => pedals.some(hand => KEYS[key]?.[hand] !== undefined)
  const presses = (key: string, isDown: boolean): void => {
    const by = KEYS[key]?.go
    if (puts !== undefined && by !== undefined && down.has(key) !== isDown) {
      letsGo(isDown ? undefined : key)
      down = new Set(isDown ? [...down, key] : [...down].filter(each => each !== key))
      if (isDown && puts(by, stands)) goesOn(key, by, HELD)
      return
    }
    if (hands === undefined || down.has(key) === isDown || (isDown && !hasHand(key))) return
    const now = new Set(down)
    if (isDown) now.add(key); else now.delete(key)
    down = now
    hands.take(orderOf(now))
  }
  const off = (): void => { down = new Set(); letsGo(); hands?.off() }
  const onKey = (press: KeyboardEvent): void => {
    if (KEYS[press.code] === undefined || press.ctrlKey || press.metaKey || press.altKey || (press.target instanceof HTMLElement && press.target.closest('input, select, textarea') !== null)) return
    if ((hands !== undefined && hasHand(press.code)) || (puts !== undefined && KEYS[press.code]?.go !== undefined)) press.preventDefault()
    presses(press.code, press.type === 'keydown')
  }
  /** The picture stands; and the role the address says was refused, or is this agent's no more. */
  let drawn = $state(false), had = false
  $effect(() => {
    if (watches.length > 0) had = true
    if (away) screen?.says('waiting')
    else if (wrong !== undefined && watches.length === 0) screen?.says('refused', wrong)
    else if (watches.length === 0) { if (said !== undefined && (had || !said.done)) screen?.says(had ? 'ended' : 'refused', said.done ? said.told : said.why) }
    else if (broken !== undefined) screen?.says('waiting')
    else if (drawn) screen?.says('live')
  })
  const PEDALS = [['KeyA', 'Left', '←'], ['KeyD', 'Right', '→'], ['KeyS', 'Brake, then back', '↓'], ['KeyW', 'Ahead', '↑'], ['Space', 'Brake', '■']] as const
  const STEPS = [['KeyS', 'One step down', '−'], ['KeyW', 'One step up', '+']] as const
  const buttons = $derived(handle !== undefined ? STEPS : PEDALS.filter(([key]) => hasHand(key)))
</script>

<svelte:window onkeydown={onKey} onkeyup={onKey} onblur={off} />
<svelte:document onvisibilitychange={() => { if (document.hidden) off() }} />

<div class="page">
  <div class="ground" class:dark={ground.isDark} bind:this={place}></div>
  {#if screen === undefined}<aside>
    {#if watches.length > 0}<strong>{timeInWords(time, about?.date)}</strong>{/if}
    {#if broken !== undefined}<p class="wrong" role="alert">Not told anything now: {asSentence(broken.why ?? 'the way to the server is lost')} What you see stands still. Your session is written down, and this page goes on by itself in a moment.</p>{/if}
    {#if away}<p class="wrong" role="alert">{AWAY}</p>{/if}
    {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}
    {#if near !== undefined}
      <section aria-label="With">
        <h2>{calledIn(near, nearOf)}</h2>
        <dl class="rows">{#each near === undefined ? [] : onCard(visual, near, nearOf) as { name, words } (name)}<div><dt>{name}</dt><dd>{words}</dd></div>{/each}{#if goal !== undefined && isLonLat(nearAt)}<div><dt>goes to</dt><dd>{goalInWords(nearAt, goal)}</dd></div>{/if}</dl>
        {#if offers.length > 0}<div class="many">{#each offers as { component, action, means } (`${component} ${action}`)}<button type="button" title={means} onclick={() => { void asks(component, action) }}>{action}</button>{/each}</div>{/if}
        {#if seat !== undefined && along !== undefined}{@const { name, eye } = along}<button type="button" onclick={() => { along = eye.seated === true ? { name, eye: eyeOver(bodyOf(visual, near)) } : { name, eye: seat } }}>{eye.seated === true ? 'See it from outside' : 'See from on board'}</button>{/if}
        <button type="button" onclick={() => { along = undefined }}>Stand still</button>
      </section>
    {/if}
    {#if others.some(({ name }) => name !== along?.name)}
      <section aria-label="Go along with"><h2>Go along with</h2><div class="many">{#each others.filter(({ name }) => name !== along?.name) as one (one.name)}<button type="button" onclick={() => { void opensAt(one.name) }}>{one.label}</button>{/each}</div></section>
    {/if}
    {#if roles.length > 0}<details open={watches.length === 0} ontoggle={event => { if (event.currentTarget.open) void list() }}><summary>Roles</summary><Roles {roles} {definitions} has={role => watches.some(each => each.from === role)} {take} {leave} holders={role => (void told, holdersOf(role, all, watches))} /></details>{/if}
    {#if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}</p>{/if}
    {#if ground.plain !== undefined}<p class="quiet">{ground.plain}</p>{/if}
    {#if missing.length > 0}<details><summary>Not drawn here</summary>{#each missing as means (means)}<p class="quiet">{means}</p>{/each}</details>{/if}
  </aside>{/if}
  {#if buttons.length > 0}
    <div class="hands">
      {#if handle !== undefined}<p><output>{stands ?? '–'}</output> {handle.means}</p>{/if}
      {#each buttons as [key, name, sign] (key)}
        <button type="button" aria-label={name} title="{name} ({key.replace('Key', '')})" class:down={down.has(key)} oncontextmenu={press => press.preventDefault()}
          onpointerdown={press => { press.currentTarget.setPointerCapture(press.pointerId); presses(key, true) }} onpointerup={() => presses(key, false)} onpointercancel={() => presses(key, false)}>{sign}</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .page { position: relative; height: 100dvh; overflow: hidden; } .ground { position: absolute; inset: 0; background: var(--plain, #cfdfe8); }
  aside { position: absolute; top: 12px; left: 12px; display: grid; gap: 14px; box-sizing: border-box; width: 260px; max-height: calc(100dvh - 24px); overflow: auto; padding: 12px 14px; border-radius: 8px; background: var(--panel); box-shadow: 0 1px 6px rgb(0 0 0 / .3); }
  strong { font-size: 22px; font-variant-numeric: tabular-nums; } section { display: grid; gap: 8px; } h2 { font-size: 16px; } p { overflow-wrap: anywhere; } .many { display: flex; flex-wrap: wrap; gap: 6px; }
  .hands { position: absolute; right: 60px; bottom: 34px; display: flex; gap: 8px; touch-action: none; user-select: none; } .hands button { width: 56px; height: 56px; font-size: 22px; box-shadow: 0 1px 6px rgb(0 0 0 / .3); } .hands .down { background: var(--accent); color: #fff; }
  .hands p { max-width: 260px; margin: 0; padding: 6px 10px; border-radius: 8px; background: var(--panel); box-shadow: 0 1px 6px rgb(0 0 0 / .3); } output { font-size: 22px; font-weight: 600; font-variant-numeric: tabular-nums; }
  @media (max-width: 760px) { aside { width: 180px; max-height: 45dvh; } .hands { right: 12px; left: 12px; justify-content: space-between; } }
</style>
