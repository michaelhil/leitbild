<script lang="ts">
  import { tick, untrack } from 'svelte'
  import { type Answer, type Data, type Definition, type Named, type SessionForm, timeInWords, scenarioOf } from '@leitbild/scenario'
  import { AWAY, type Client, type InSession, type Inside, type Watch, asSentence, mineIn, ofThisProgram, saidBy, seenIn, untilAnswered } from '@leitbild/view'
  import Find from '../Find.svelte'
  import type { Reach } from '../panel.ts'
  import { lineInWords, otherViews, recordedInWords, visualOf } from '../visuals.ts'
  import { addressAt, addressOf, themeHere } from './address.ts'
  import type { AIs } from './ais.ts'
  import AlarmSound from './AlarmSound.svelte'
  import { asksInWords, asksOf } from './asks.ts'
  import { audible } from './heard.ts'
  import AskAI from './AskAI.svelte'
  import ChangeIt from './ChangeIt.svelte'
  import { type Goes, LOOKS_AGAIN, doneIn, readsGoes, undoesInWords } from './back.ts'
  import { type ToRequest, takesBack } from './changes.ts'
  import ComponentCard from './ComponentCard.svelte'
  import Contained from './Contained.svelte'
  import { evenly, inTurn } from './evenly.ts'
  import CannotGoOn from './CannotGoOn.svelte'
  import Folded from './Folded.svelte'
  import { signsOn } from './found.ts'
  import GoBack from './GoBack.svelte'
  import GoOn from './GoOn.svelte'
  import { GO_ON, hearsGoal } from './going-on.ts'
  import type { MapGround } from './ground.ts'
  import { preparedIn } from '../at-a-glance.ts'
  import { type Role, holdersOf, isForAskedIn, roomForAnother, rolesFrom } from './holders.ts'
  import { NEAR, type ScenarioMap, createScenarioMap } from './map.ts'
  import { opensAs } from './opens.ts'
  import { orderOf } from './order.ts'
  import { insideFrom, insideOf, seatIn } from './inside.ts'
  import { COLUMN, type Choice, choicesIn, frontOf, isLarge, madeLarge, NARROW, placeOf, rememberedAs, roomsOf, shareOf } from './large.ts'
  import LargePanels from './LargePanels.svelte'
  import Legend from './Legend.svelte'
  import { layersOn, seenOn } from './layers.ts'
  import OwnSession from './OwnSession.svelte'
  import PanelOf from './PanelOf.svelte'
  import Pointing from './Pointing.svelte'
  import { type Onto, isGoalOf, senderOf } from './pointing.ts'
  import Roles from './Roles.svelte'
  import Speed from './Speed.svelte'
  import { STANDS, hearsSpeed, heardSpeed } from './speed-told.ts'
  import { type First, type Panel, type ToChange, aboutIn, brokenIn, calledIn, definitionOf, faultsIn, firstsIn, linesOf, onMap, opensOver, panelIn, onEarth, pointedAt, requestable, roleFor, seenBy, setsTheSpeed, speedFrom, standing, unheard } from './shown.ts'
  import { letsItPass, maySetSpeed } from './who.ts'
  import { inLabels } from './words.ts'

  /** One session of any scenario: its map, its roles, the panels that stand by themselves, a card for the component that is chosen, and what was written down. */
  const { client, ais, session, from: asked, component, ground, goes, inside }: {
    readonly client: Client; readonly ais: AIs; readonly session: InSession; readonly ground: MapGround
    /** The roles the address says: they are taken where this agent may, and the view opens from the first. */
    readonly from: readonly string[]
    /** The component the address says: its card is open, and the map opens over it. */
    readonly component: string | undefined; readonly goes: (session?: string) => void
    /** Has the page around this one show the picture from inside a vehicle. Undefined: nothing is offered. */
    readonly inside: ((from: Inside) => void) | undefined
  } = $props()
  let roles = $state.raw<readonly Role[]>([]), watches = $state.raw<readonly Watch[]>([]), definitions = $state.raw<ReadonlyMap<string, Definition>>(new Map()), begun = $state(false)
  /** What came while the page was open, the newest first; and how a role was lost, as the session said it. */
  let came = $state.raw<readonly string[]>([]), gone = $state<string>()
  let near = $state.raw<readonly Watch[]>([]), away = $state(false), isOver = false
  let said = $state.raw<Answer>(), wrong = $state<string>(), chosen = $state<string | undefined>(untrack(() => component)), told = $state(0), mapAt = $state<HTMLElement>(), drawn = $state.raw<ScenarioMap>(), change = $state.raw<ToChange>(), about = $state.raw<SessionForm>(), scenario = $state<string>(), me = $state<string>()

  const all = $derived((void told, seenBy(watches))), written = $derived((void told, linesOf([...watches, ...near]))), lines = $derived(written.filter(line => line.undone === undefined))
  const time = $derived((void told, Math.max(0, ...watches.map(watch => watch.time)))), top = $derived(all.get('/')?.session ?? about), shown = $derived(onMap(all, definitions, time))
  const broken = $derived((void told, brokenIn(watches))), faults = $derived((void told, faultsIn(watches)))
  const prepared = $derived(preparedIn(all, definitions))
  const card = $derived(all.get(chosen ?? '')), panel = $derived((void told, panelIn(card, all, definitions, watches))), may = $derived((void told, card === undefined ? [] : requestable(watches, card.name)))
  const own = $derived((void told, standing(all, definitions, watches))), pointed = $derived(pointedAt(own))
  const remembers = choicesIn(() => localStorage)
  let choices = $state.raw(remembers.all())
  const standsLarge = ({ held, visual }: Panel): boolean => isLarge(visual, choices[rememberedAs(held.of)])
  const order = $derived(orderOf(own.filter(panel => !standsLarge(panel)), new Set(watches.map(({ from }) => from)), came, all, definitions))
  $effect(() => {
    const name = opening
    if (name === undefined || !order.latest.some(({ held }) => held.name === name)) return
    opening = undefined
    void tick().then(() => bringsIn(page?.querySelector<HTMLElement>(`.its[data-panel="${CSS.escape(name)}"] > section`) ?? undefined))
  })
  /** The panels that are drawn: one that is folded with others is not. */
  const open = $derived(own.filter(panel => !order.folded.some(({ each }) => each.some(one => one.panel === panel)))), stands = $derived(open.some(({ held, visual }) => held.name === card?.name || (visual.opens === 'once' && visual.code === panel?.visual.code)))
  /** A look more for each panel whose lines the roles' own looks do not tell. As text, so that it is begun anew only when it is another. */
  const wanted = $derived((void told, JSON.stringify(unheard(own, watches))))
  const hasRole = (role: string): boolean => watches.some(each => each.from === role)
  /** The large panels, those of this agent's roles first: they stand in one place, one in front. `fronts`: what was asked for there, the last first. */
  const large = $derived((void told, [...own.filter(({ held }) => hasRole(held.name)), ...own.filter(({ held }) => !hasRole(held.name)), ...(panel === undefined || stands ? [] : [panel])].filter(standsLarge)))
  let fronts = $state.raw<readonly string[]>([]), width = $state(innerWidth), isFolded = $state<string>(), page = $state<HTMLElement>()
  const isNarrow = $derived(width <= NARROW), front = $derived(frontOf(large.map(({ held }) => held.name), fronts, width)), inFront = $derived(large.find(({ held }) => held.name === front))
  const choice = $derived(choices[rememberedAs(inFront?.held.of)]), place = $derived(placeOf(inFront?.visual ?? {}, width, choice, inFront !== undefined && !own.includes(inFront)))
  /** Only while the one is in front that was there when it was folded: whatever comes in front is seen. */
  const folded = $derived(isFolded !== undefined && isFolded === front), share = $derived(shareOf(place, width, choice)), hasBar = $derived(large.length > 0 || isNarrow), rooms = $derived(roomsOf(hasBar ? place : undefined, share, folded, width))
  /** On a narrow page the column is not seen while something else is in front. `silence`: stops the alarm that sounds now, and is there while one does. */
  const isHidden = $derived(isNarrow && (folded || front !== COLUMN))
  let silence = $state.raw<(() => void) | undefined>(), isSoundHeld = $state(false)
  const toFront = (name: string): void => { fronts = [name, ...fronts.filter(one => one !== name)].slice(0, 20) }
  const choosesFor = (held: Panel['held'] | undefined, next: Choice): void => { const of = rememberedAs(held?.of); choices = { ...choices, [of]: { ...choices[of], ...next } }; remembers.keep(choices) }
  const chooses = (next: Choice): void => { choosesFor(inFront?.held, next); if (next.place === 'side') toFront(COLUMN) }
  const enlarges = ({ held, visual }: Panel): (() => void) | undefined => (visual.wide === 'side' ? () => { choosesFor(held, { place: madeLarge(width) }); toFront(held.name); isFolded = undefined } : undefined)
  const forAIs = $derived((void told, roles.filter(role => isForAskedIn(role) && roomForAnother(role, hasRole(role.name), holdersOf(role.name, all, watches, me)))))
  /** Who else is in a role and has come from it lately. An engine never keeps a session from resting. */
  const alsoHere = $derived((void told, [...new Set(roles.flatMap(({ name }) => { const { by, away } = holdersOf(name, all, watches, me); return by.filter(who => who !== me && !who.startsWith('engine ') && !away.includes(who)) }))]))
  /** The roles this agent has stand by themselves where the list is long. */
  const FEW = 6, folds = $derived(watches.length > 0 && roles.length > FEW)
  /** Who may set the speed, where this agent may not. */
  const clock = $derived((void told, speedFrom(watches))), setsSpeed = $derived(change?.may.includes('set') === true || clock !== undefined)
  /** An engine would not begin from what was kept: the server tells it to every role. Then no speed is offered, and what is left is to start anew. */
  const goesOn = $derived(top?.['goes on'] !== false)
  $effect(() => { if (!goesOn) untrack(() => { toFront(COLUMN) }) })
  /** What lets it go on to a time, and the time it goes on to now, whoever let it. */
  const goer = $derived((void told, speedFrom(watches, GO_ON))), goesTo = $derived([...all.values()].find(({ of }) => setsTheSpeed(of))?.variables?.['goes on to']), goal = $derived(typeof goesTo === 'number' ? goesTo : undefined)
  const others = $derived(setsSpeed || scenario === undefined ? [] : maySetSpeed(definitions.get(scenario), roles, definitions))
  const itStands = $derived((void told, top?.speed === 0 ? letsItPass(others, roles, role => holdersOf(role, all, watches, me)) : undefined))
  /** More components than these are looked for by their names, and not only in the list. */
  const MANY = 20
  /** What the roles see that nothing else they see contains: where the list of components begins. */
  const outermost = $derived.by(() => { const inner = new Set([...all.values()].flatMap(held => held.contains)); return [...all.keys()].filter(name => !inner.has(name)) })

  /** What was looked for on the map last. */
  let sought = $state.raw<{ readonly name: string; readonly at: { readonly lon: number; readonly lat: number } }>()
  const toMap = (name: string): (() => void) | undefined => {
    const held = all.get(name), at = held === undefined || held.role !== undefined ? undefined : opensOver(held, all, definitions, NEAR)
    return at === undefined || drawn === undefined ? undefined : () => { if (hasBar && place === 'alone') isFolded = front; sought = { name, at }; drawn?.opensAt(at) }
  }
  /** The components that were opened here since the session began. */
  let opened = $state.raw<ReadonlySet<string>>(new Set())
  /** `first`: the role whose panel it is given to; what is requested there is requested from that role where it may. */
  const looksAt = (component: string, since?: number): Promise<Answer> => session.look(seesIt(component), { component, ...(since === undefined ? {} : { since }) })
  const NO_ROLE = (component: string, action: string): Answer => ({ done: false, because: 'role', why: `None of your roles may request ${action} of ${component}.`, instead: 'Take a role that may.' })
  const requests = async (first: string | undefined, { component, action, sent, reverses }: ToRequest): Promise<Answer> => {
    const role = roleFor(watches, component, action, first)
    if (role === undefined) return NO_ROLE(component, action)
    const answer = await session.request(role, component, action, sent, reverses === undefined ? {} : { reverses })
    // What this agent opened itself comes in front, and not what another did.
    if (answer.done && action === 'take in' && typeof sent?.name === 'string') { opening = `${component === '/' ? '' : component}/${sent.name}`; toFront(opening) }
    return inLabels(answer, component, action, all, definitions)
  }
  const reachFrom = (first?: string): Reach => ({
    get all() { return all }, get definitions() { return definitions }, get lines() { return lines }, get time() { return time }, get date() { return top?.date }, get broken() { return broken },
    may: (component, action) => (void told, roleFor(watches, component, action) !== undefined),
    request: (component, action, sent) => requests(first, { component, action, ...(sent === undefined ? {} : { sent }) }),
    tries: async (component, action, sent) => {
      const role = roleFor(watches, component, action, first)
      return role === undefined ? NO_ROLE(component, action) : inLabels(await session.request(role, component, action, sent, { tried: true }), component, action, all, definitions)
    },
    hold: (component, action, sent, hears = () => undefined) => evenly(session.hold(roleFor(watches, component, action, first) ?? '', component, action, sent, hears)),
    looksAt,
    choose: component => { chosen = component }, toMap, isOpened: component => opened.has(component), opens: component => { opened = new Set([...opened, component]) },
  })
  const reach = reachFrom(), reachIn = ({ held }: Panel): Reach => (held.role === undefined ? reach : reachFrom(held.name))

  /** What waits for an answer that this agent may give, and whether its panel is in sight: on a narrow page it may be behind another, on a wide one the column scrolls. */
  const asking = $derived((void told, asksOf(own, reach.may, time)))
  // `null` once its element is gone, as where the session ended.
  let asksAt = $state<HTMLElement | null>(), isAskSeen = $state(false)
  $effect(() => {
    if (asksAt === undefined || asksAt === null) return
    const sees = new IntersectionObserver(told => { isAskSeen = told.at(-1)?.isIntersecting === true })
    sees.observe(asksAt)
    return () => { sees.disconnect(); isAskSeen = false }
  })
  const showsAsks = async (): Promise<void> => {
    if (isNarrow) { toFront(COLUMN); isFolded = undefined }
    await tick()
    asksAt?.scrollIntoView({ block: 'start' })
    asksAt?.focus({ preventScroll: true })
  }

  /** The component that is chosen, where it is sent by pointing on the map, and what was pressed there since. */
  const sender = $derived((void told, senderOf(card, definitionOf(card, definitions), action => reach.may(card?.name ?? '', action))))
  let pressed = $state.raw<Onto>()
  const aim = $derived.by(() => { if (sender === undefined || pressed === undefined || !('name' in pressed)) return undefined; const to = all.get(pressed.name); return to !== undefined && isGoalOf(sender, to, definitionOf(to, definitions)) ? to : undefined })
  /** What is gone or over meanwhile is offered no more. */
  const onto = $derived(sender === undefined || pressed === undefined || ('name' in pressed && aim === undefined) ? undefined : pressed)
  /** A mark was pressed: it is chosen, or what is chosen can be sent to it. */
  const press = (name: string): void => {
    sought = undefined
    const to = all.get(name)
    if (sender !== undefined && to !== undefined && isGoalOf(sender, to, definitionOf(to, definitions))) pressed = { name }
    else chosen = name
  }
  $effect(() => { const now = chosen; untrack(() => {
    pressed = undefined
    if (now === undefined) return
    reach.opens(now)
    const isIts = large.some(({ held }) => held.name === now)
    toFront(isIts ? now : COLUMN)
    if (isIts || isNarrow) isFolded = undefined
  }) })
  /** What a shelf in the chosen component offers first and is shown large, as the overview of a plant: opened from its card. */
  const firsts = $derived((void told, card === undefined ? [] : firstsIn(card, all, definitions))), mayOpen = ({ shelf, open }: First): boolean => open !== undefined || reach.may(shelf, 'take in')
  const first = $derived(firsts.find(one => isLarge(visualOf(definitions.get(one.offer.of), 'panel') ?? {}) && mayOpen(one)))
  /** And what the shelves offer that is about it: the display of a part. */
  const its = $derived((void told, card === undefined ? [] : [...(first === undefined ? [] : [first]), ...aboutIn(card, all, definitions).filter(one => mayOpen(one) && one.offer.of !== first?.offer.of)]))
  $effect(() => { for (const { offer } of firsts) learn(offer.of) })
  const openIts = async ({ shelf, offer, name, open }: First): Promise<void> => {
    if (open !== undefined) { toFront(open); isFolded = undefined } else said = await reach.request(shelf, 'take in', { name, of: offer.of })
  }
  /** What was gone to on the map stands out until something else is pointed at: two rings would leave open which of them is meant. */
  let pointedLast = ''
  $effect(() => { const now = [...pointed].join(); if (now === pointedLast) return; pointedLast = now; if (now !== '' && sought !== undefined && !pointed.has(sought.name)) sought = undefined })
  $effect(() => { drawn?.spot(onto !== undefined && 'at' in onto ? onto.at : sought?.at) })
  /** Whatever chose a component, its card is seen: a list may lie far below it. What chose it stays in sight above the card where it stood there, as the buttons of a guide do. */
  let cardAt = $state<HTMLElement>()
  /** Of the column, what the clock and the speeds take, which stay at its top. */
  let headed = $state(0)
  const bringsIn = (one: HTMLElement | undefined): void => {
    const column = one?.closest('aside'), top = one?.getBoundingClientRect().top, around = column?.getBoundingClientRect()
    if (column && top !== undefined && around !== undefined && (top < around.top + headed || top > around.bottom - 80)) column.scrollTop += top - around.top - (top < around.top + headed ? headed + 10 : around.height * 0.45)
  }
  $effect(() => { void chosen; void tick().then(() => bringsIn(cardAt)) })
  /** What this agent opened last, until its panel is there: a procedure comes to the top of the column, and what opened it may lie far below. */
  let opening = $state<string>()

  /** The change made last, as long as it can be taken back, and what the session said to it. */
  let back = $state.raw<ToRequest>()
  const changeIt = async (change: ToRequest): Promise<Answer> => {
    const answer = await requests(undefined, change), next = takesBack(change, answer)
    said = answer
    // What the session does not take back now it does not take back later either. What did not reach it may be sent again.
    if (!answer.done && answer.because === 'data' && change === back) back = undefined
    if (!answer.done) return answer
    back = next
    if (change.action === 'take in' && next !== undefined) chosen = next.component
    if (change.action === 'take out' && chosen === change.component) chosen = undefined
    return answer
  }

  const learning = new Set<string>()
  const learn = (of: string | undefined): void => {
    if (of === undefined || learning.has(of)) return
    learning.add(of)
    void client.definition(of).then(definition => { if (definition === undefined) learning.delete(of); else definitions = new Map(definitions).set(of, definition) })
  }
  /** The definitions of what came: what it means and how it is shown stand there and not in a look. */
  const learnAll = (): void => { for (const { of } of seenBy(watches).values()) learn(of) }
  const draws = inTurn(() => { told += 1; learnAll(); return tick() })
  /** The address says the session and the roles this agent has in it, so that it can be opened again, or sent to another. */
  const readdress = (): void => history.replaceState(null, '', addressOf(session.name, [...watches].sort((a, b) => Number(asked.includes(b.from)) - Number(asked.includes(a.from))).map(({ from }) => from), themeHere()))
  const watch = async (from: string, opens: boolean): Promise<Answer> => {
    let one: Watch | undefined
    const answer = await session.watch(from, now => {
      // The first telling is what the role sees, and not what came.
      if (one !== undefined && now.came.length > 0) came = [...now.came, ...came.filter(name => !now.came.includes(name))].slice(0, 50)
      // A role that is no longer this agent's: it was let go, it left, or the session has ended.
      if (one?.is === 'over') { const { why } = one; watches = watches.filter(each => each !== one); if (why !== undefined) gone = why; seatGone(from); readdress(); void list() }
      draws.told()
    }, undefined, true)
    if ('done' in answer) return said = answer
    one = answer
    watches = [...watches.filter(each => each.from !== from), answer]
    learnAll(), readdress()
    // Waited for: where the address says a component, the map goes over that after this.
    const at = opens ? await opensAs(client, session.name, from, answer.components) : undefined
    if (at !== undefined) drawn?.opensAt(at)
    return { done: true }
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
    // Who opens this page is a person (83), and keeps under their own name.
    const { sessions, under } = mineIn(its), has = sessions.find(each => each.name === session.name)?.roles ?? [], first = asked[0] ?? has.at(-1)
    me = under?.replace(/^agent\//, 'person ')
    for (const role of new Set([...has, ...asked])) if (!hasRole(role)) { const came = await (has.includes(role) ? watch : take)(role, role === first); if (isAway(came)) return came }
    return answer
  }
  const begin = async (): Promise<void> => {
    const answer = await untilAnswered(tryToBegin, { wait: ofThisProgram.wait, isOver: () => isOver, away: is => { away = is; if (said?.done === false && said.because === 'server') said = undefined } })
    if (isOver) return
    if (!answer.done) { wrong = saidBy(answer); return }
    const held = all.get(component ?? ''), at = onEarth(held)
    if (component !== undefined && held === undefined) wrong = `None of your roles sees ${component}.`
    if (at !== undefined) drawn?.opensAt({ lon: at.lon, lat: at.lat, up: NEAR })
    begun = true
  }
  const take = async (role: string, opens = true): Promise<Answer> => { gone = undefined; const answer = said = await session.request(undefined, role, 'take'); if (answer.done) return watch(role, opens); await list(); return answer }
  /** The picture this page had shown last, and by whose eyes. */
  let picture: Inside | undefined
  const looksOut = $derived(inside === undefined ? undefined : (from: Inside): void => { picture = from; inside(from) })
  /** The role is this agent's no more: a picture from it would stand still, so it goes on from another role that sees the same vehicle. */
  const seatGone = (role: string): void => {
    if (picture?.role !== role) return
    const vehicle = picture.component ?? scenarioOf(role) ?? '', next = insideOf(vehicle, watches.map(({ from }) => from), seesIt(vehicle) || undefined, all, definitions)
    if (next !== undefined) looksOut?.(next.from)
  }
  /** Takes a seat in a vehicle and, once this agent has it, looks out from it. */
  const drive = async (role: string): Promise<void> => { if ((await take(role)).done) looksOut?.({ role }) }
  const leave = async (role: string): Promise<void> => {
    const answer = await session.request(undefined, role, 'leave')
    if (answer.done) { gone = undefined; watches.find(each => each.from === role)?.close(); watches = watches.filter(each => each.from !== role); seatGone(role); readdress() }
    said = answer
  }
  const sendOut = async (role: string, who: string): Promise<void> => { said = await reach.request(role, 'leave', { who }) }
  const setSpeed = async (speed: number): Promise<void> => {
    // Set from the component for it, it no longer goes on to a time from then on; set at "/", only once the time passes again.
    const answer = change?.may.includes('set') && (goal === undefined || clock === undefined) ? await session.request(change.from, '/', 'set', { session: { speed } })
      : clock !== undefined ? await reach.request(clock, 'set speed', { speed }) : undefined
    // The button that is lit says that it was done.
    said = answer?.done === false ? answer : undefined
    // A role that does not see the whole is told the speed only when it looks again.
    looks += 1
  }
  /** The line that it goes on says so: only a refusal is said beside it. */
  const goOn = async (sent: Named<Data>): Promise<void> => { if (goer === undefined) return; const answer = await reach.request(goer, GO_ON, sent); said = answer.done ? undefined : answer }
  /** That it was done the sentence beside the buttons says, to everyone: it is not said twice. */
  const setBack = async (to: number): Promise<void> => { if (change === undefined) return; const answer = await session.request(change.from, '/', 'set', { of: `session/${session.name}/time ${to}` }); said = answer.done ? undefined : answer; await list() }
  const seesIt = (name: string): string => [...watches].reverse().find(each => each.components.has(name))?.from ?? ''
  const viewsAt = (name: string) => otherViews(definitionOf(all.get(name), definitions)).map(view => ({ name: view, address: addressAt(view, session.name, name, seesIt(name), themeHere()) }))
  const ride = $derived((void told, inside === undefined || card === undefined ? undefined : insideOf(card.name, watches.map(({ from }) => from), seesIt(card.name), all, definitions)))

  $effect(() => { void begin(); return () => { isOver = true; draws.end(); for (const each of watches) each.close() } })
  $effect(() => {
    if (mapAt === undefined) return
    // They are for the map while it has the focus, or nothing has.
    const element = mapAt, hasKeys = (event?: KeyboardEvent): boolean => { const at = (event?.target ?? document.activeElement) as Node | null; return element.closest('[inert]') === null && (at === document.body || element.contains(at)) }
    const made = createScenarioMap({ element, hasKeys, style: ground.style, chosen: press, pressed: at => { if (sender?.pointing.places !== undefined) pressed = { at } }, wrong: why => { wrong = why } })
    drawn = made
    return () => { drawn = undefined; made.end() }
  })
  $effect(() => {
    let over = false
    const open: Watch[] = []
    for (const { name, from } of JSON.parse(wanted) as ReturnType<typeof unheard>) void session.watch(from, draws.told, name).then(answer => {
      if ('done' in answer) return
      if (over) return answer.close()
      open.push(answer), near = [...open]
    })
    return () => { over = true, near = []; for (const each of open) each.close() }
  })
  /** The layers that are hidden, on this page alone: the session is not told of it. */
  let hidden = $state.raw<ReadonlySet<string>>(new Set())
  const hides = (layer: string, is: boolean): void => { hidden = new Set(is ? [...hidden, layer] : [...hidden].filter(one => one !== layer)) }
  const standsOut = $derived(aim === undefined && sought === undefined ? pointed : new Set([...pointed, ...[aim?.name, sought?.name].filter(name => name !== undefined)])), onIt = $derived(seenOn(shown, hidden, standsOut))
  $effect(() => { drawn?.show(onIt, standsOut) })
  $effect(() => { const whole = all.get('/'); document.title = whole === undefined ? 'Scenario' : calledIn(whole, definitionOf(whole, definitions)) })
  /** Counts the looks at "/": one more when it went back or forward, and once a minute. */
  let looks = $state(0), ways = $state.raw<Goes>()
  const reads = readsGoes(), done = $derived(doneIn(lines, name => definitions.get(name)))
  const undoes = (to: number): string => undoesInWords(done, to, name => { const held = all.get(name); return held === undefined ? name : calledIn(held, definitionOf(held, definitions)) }, top?.date, time)
  $effect(() => {
    void told
    const now = reads({ isTold: watches.length > 0, time, session: top, lines, requestedAt: done[0]?.time, real: Date.now() / 1000 })
    ways = now
    if (now.isNew) untrack(() => { looks += 1 })
  })
  // Another set the speed, or let the time pass: a role that does not see the whole is told that only by a look. One that stands tells nothing, so it
  // is listened to once a second too.
  const isOtherSpeed = hearsSpeed()
  let seconds = $state(0)
  $effect(() => { const every = setInterval(() => { seconds += 1 }, 1_000); return () => clearInterval(every) })
  $effect(() => {
    void told
    void seconds
    const speed = top?.speed === undefined ? undefined : Math.min(top.speed, top['runs at'] ?? top.speed)
    if (isOtherSpeed({ time, real: Date.now() / 1000, speed, lines, isSilent: watches.length === 0 || broken !== undefined || document.hidden })) untrack(() => { looks += 1 })
  })
  /** How fast the time really passes, by the page's own clock; undefined where that is the speed that was set. */
  let runs = $state<number>()
  const heard = heardSpeed()
  $effect(() => { void told; void seconds; runs = heard({ time, real: Date.now() / 1000, speed: top?.speed, isSilent: watches.length === 0 || broken !== undefined || document.hidden }) })
  // Where the clock stops, by whatever it is, nothing more may be told: the speed goes by itself.
  $effect(() => { void time; const once = setTimeout(() => { runs = undefined }, STANDS * 1_000); return () => clearTimeout(once) })
  $effect(() => { const every = setInterval(() => { looks += 1 }, LOOKS_AGAIN); return () => clearInterval(every) })
  const isOtherGoal = hearsGoal()
  // The speed is set right after the time was reached: a look that comes between the two still says the one before, so one more follows.
  $effect(() => { if (!isOtherGoal(goal)) return; untrack(() => { looks += 1 }); const once = setTimeout(() => { looks += 1 }, 1_000); return () => clearTimeout(once) })
  // As fast as the engines compute is told by a look, and may be another on the way.
  const going = $derived(goal !== undefined && top?.speed !== 0)
  $effect(() => { if (!going) return; const every = setInterval(() => { looks += 1 }, 5_000); return () => clearInterval(every) })
  // What may be done with the whole session is told in a look at "/", which is answered from every role (58). While nothing is told, what was
  // so stays: a look that is refused then says nothing of it. Once the page is told again, it is looked at anew.
  const isTold = $derived(broken === undefined)
  $effect(() => {
    if (!isTold) return
    let old = false
    void looks
    void Promise.all(watches.map(async ({ from }) => ({ from, seen: seenIn(await session.look(from, { component: '/' })) }))).then(async looks => {
      // A role that does not see the whole is not told what it is of: the list of this agent's own sessions says it.
      const its = looks.length === 0 || looks.some(({ seen }) => seen?.of !== undefined) ? undefined : mineIn(await client.mine()).sessions.find(each => each.name === session.name)?.scenario
      if (old) return
      const whole = looks.find(({ seen }) => seen?.session !== undefined)?.seen
      about = whole?.session, scenario = whole?.of ?? its
      learn(scenario)
      const { from, seen } = looks.find(each => (each.seen?.['may be changed']?.length ?? 0) > 0) ?? {}
      change = from === undefined ? undefined : { from, may: seen?.['may be changed'] ?? [] }
    })
    return () => { old = true }
  })
</script>

<svelte:window bind:innerWidth={width} />

<div class="page" class:covered={hasBar && place === 'alone' && !folded} style:grid-template-rows={rooms.rows} style:grid-template-columns={rooms.columns} bind:this={page}>
  <aside hidden={isHidden} style:scroll-padding-top="{headed}px">
    <header bind:offsetHeight={headed}>
      {#if watches.length > 0}<strong>{timeInWords(time, top?.date)}</strong>{#if top !== undefined && top.date === undefined}<span class="quiet">time of the session</span>{/if}{/if}
      {#if !goesOn}<span class="quiet">cannot go on</span>
      {:else if setsSpeed}<Speed speed={top?.speed} limit={top?.limits?.speed} sets={setSpeed} />
      {:else if top !== undefined}<span class="quiet">{top.speed === 0 ? 'stands' : `× ${top.speed}`}</span>{/if}
    </header>
    {#if !goesOn}<CannotGoOn {client} {scenario} {goes} />{:else}
    <GoOn spec={goer === undefined ? undefined : definitionOf(all.get(goer), definitions)?.actions?.[GO_ON]} {goal} speed={runs ?? top?.speed} limit={top?.limits?.speed} {time} date={top?.date} sends={goOn} />
    {#if itStands !== undefined}<p>{itStands}</p>
    {:else if top !== undefined && others.length > 0}<p class="quiet">The speed is set from {others.map(({ name, label }) => (label === name ? name : `“${label}” (${name})`)).join(' or ')}.</p>{/if}
    <!-- Its line stands also while there is nothing to say: what lies below does not move under the hand. -->
    {#if runs !== undefined || (goesOn && setsSpeed)}<p class="quiet">{runs === undefined ? '\u00a0' : `It runs at × ${runs}.`}</p>{/if}
    {#if watches.length > 0 && ways !== undefined}<GoBack goes={ways} {time} date={top?.date} {undoes} does={change?.may.includes('set') ? setBack : undefined} />{/if}{/if}
    {#if broken !== undefined}<p class="wrong" role="alert">Not told anything now: {asSentence(broken)} Your session is written down, and this page goes on by itself in a moment.</p>{/if}
    <AlarmSound {all} {definitions} near={audible(watches, all, definitions)} sounds={(its, isHeld) => { silence = its, isSoundHeld = isHeld }} />
    {#each prepared as sentence (sentence)}<p role="status">{sentence}</p>{/each}
    {#if away}<p class="wrong" role="alert">{AWAY}</p>{/if}
    {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}

    {#if gone !== undefined}<p role="status">{asSentence(gone)}</p>{/if}
    <!-- What led through it leads nowhere where it cannot go on, and nothing is answered there. -->
    {#if goesOn && order.asks.length > 0}<div class="asking-panels" bind:this={asksAt} tabindex="-1">{#each order.asks as one (one.held.name)}<PanelOf panel={one} reach={reachIn(one)} />{/each}</div>{/if}
    {#each [...(goesOn ? order.leads : []), ...order.roles, ...order.latest] as one (one.held.name)}<div class="its" data-panel={one.held.name}><PanelOf panel={one} reach={reachIn(one)} named={one.held.role !== undefined} enlarge={enlarges(one)} /></div>{/each}
    {#if card !== undefined}<div bind:this={cardAt}>{#key card.name}<ComponentCard held={card} {reach} {may} {panel} standsAlready={stands || (panel !== undefined && standsLarge(panel))} opens={its.map(one => ({ words: `${one.open === undefined ? 'Open' : 'Show'} “${one.offer.label}”`, does: () => openIts(one) }))} linesAt={looksAt} releases={top?.releases} views={viewsAt(card.name)} {ride} inside={looksOut}>
      {#snippet changes()}<ChangeIt held={card} definition={definitionOf(card, definitions)} may={action => reach.may(card.name, action)} definitions={() => client.definitions()} middle={shown.length > 0 && drawn !== undefined ? () => drawn?.middle() : undefined}
        request={(action, sent) => changeIt({ component: card.name, action, ...(sent === undefined ? {} : { sent }) })} />{/snippet}
    </ComponentCard>{/key}</div>{/if}
    {#if said !== undefined}<p role="status" class:wrong={!said.done}>{saidBy(said)}</p>{/if}
    {#if back !== undefined}<div><button type="button" onclick={() => { if (back !== undefined) void changeIt(back) }}>Take it back</button> <span class="quiet">{back.component}</span></div>{/if}
    {#each faults as fault, at (at)}<p class="wrong">{fault.component}: {fault.why}</p>{/each}
    {#if goesOn && faults.some(({ component }) => all.get(component)?.engine?.stands !== undefined)}<p role="status">What stands does nothing more, and all else goes on. To have it begin anew, go back to a time before that, or start the scenario again. If it stands again, tell whoever runs this server.</p>{/if}

    {#if roles.length > 0}
      <section aria-label="Roles">
        <h2>Roles</h2>
        {#snippet listed(some: readonly Role[])}<Roles roles={some} {definitions} has={hasRole} {take} {leave} holders={role => (void told, holdersOf(role, all, watches, me))} {sendOut}
          ride={role => (void told, inside === undefined ? undefined : insideFrom(role, all, definitions))} inside={looksOut} seat={role => (void told, inside === undefined ? undefined : seatIn(role, all, definitions))} {drive} />{/snippet}
        {#if folds}{@render listed(roles.filter(({ name }) => hasRole(name)))}<details ontoggle={event => { if (event.currentTarget.open) void list() }}><summary>The others <span class="quiet">{roles.length - watches.length}</span></summary>{@render listed(roles.filter(({ name }) => !hasRole(name)))}</details>
        {:else}{@render listed(roles)}{/if}
        {#if watches.length === 0 && begun}<p>Take a role to see what it sees.</p>{/if}
      </section>
    {/if}
    {#each order.rest as one (one.held.name)}<PanelOf panel={one} reach={reachIn(one)} named={one.held.role !== undefined} enlarge={enlarges(one)} />{/each}
    {#each order.folded as lot (lot.code)}<Folded {lot} reach={reachIn} enlarge={enlarges} />{/each}
    {#if watches.length > 0}<AskAI {ais} {me} session={session.name} looks={list} roles={forAIs} />{/if}
    {#if all.size > 0}<section aria-label="What you see"><h2>What you see</h2>{#if all.size > MANY}<Find {reach} {chosen} picks={reach.choose} />{/if}<Contained names={outermost} {reach} {chosen} outer /></section>{/if}

    <OwnSession {client} {session} about={top} {change} {alsoHere} {goes} renewed={() => { opened = new Set(); void begin() }} over={() => { roles = [] }} />

    {#if watches.length > 0}
      <section aria-label="Written down">
        <h2>Written down</h2>
        <ol class="lines">{#each written.slice(0, 50) as line (line.n)}<li class:undone={line.undone !== undefined}>{#if line.undone !== undefined}<b>undone</b> {/if}<span class="quiet">{timeInWords(line.time, top?.date, time)}</span> {lineInWords(line, top?.date, time)} <small class="quiet">{recordedInWords(line, top?.releases)}</small></li>{:else}<li class="quiet">Nothing yet.</li>{/each}</ol>
      </section>
    {/if}
  </aside>
  {#if goesOn && asking > 0 && !isNarrow && !isAskSeen}<button type="button" class="asking" onclick={showsAsks}>{asksInWords(asking)}. Show it</button>{/if}
  <div class="ground" inert={hasBar && place === 'alone' && !folded}><div class="map" class:dark={ground.isDark} bind:this={mapAt}></div>
    {#if sender !== undefined && card !== undefined}{#key card.name}<Pointing {sender} called={calledIn(card, definitionOf(card, definitions))} {onto} there={aim === undefined ? 'this place' : calledIn(aim, definitionOf(aim, definitions))} {time} request={(action, sent) => reach.request(card.name, action, sent)}
      shows={aim === undefined ? undefined : () => { chosen = aim.name }} closes={() => { pressed = undefined }} />{/key}{/if}
    <Legend states={signsOn(onIt)} layers={layersOn(shown, all, definitions)} {hidden} {hides} />
    {#if ground.plain !== undefined}<p class="plain">{ground.plain}</p>{/if}</div>
  {#if hasBar}<LargePanels panels={large} silence={isHidden ? silence : undefined} {isSoundHeld} asks={goesOn && isNarrow && asking > 0 ? { words: asksInWords(asking), shows: showsAsks } : undefined} {front} {place} {share} {folded} {width} {reach} {reachIn} around={() => page?.getBoundingClientRect()} {chooses}
    address={({ held: { name } }) => addressAt('panel', session.name, name, seesIt(name), themeHere())} picks={name => { toFront(name); isFolded = undefined }} folds={is => { isFolded = is ? front : undefined }} />{/if}
</div>

<style>
  .page { position: relative; display: grid; height: 100dvh; }
  aside { display: grid; grid-area: 1 / 1 / -1 / 2; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 18px; overflow: auto; padding: 14px 16px; border-right: 1px solid var(--edge); background: var(--panel); }
  header { position: sticky; top: -14px; z-index: 1; margin: -14px -16px 0; padding: 14px 16px 8px; background: var(--panel); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; } strong { font-size: 22px; font-variant-numeric: tabular-nums; }
  section { display: grid; gap: 8px; } h2 { font-size: 16px; } p { overflow-wrap: anywhere; }
  aside[hidden] { display: none; } .its { display: contents; }
  /* Before anything was ever asked it takes no room, as its panel does not. */
  .asking-panels { display: grid; gap: 18px; } :global(.page .asking-panels:not(:has(section > *))) { display: none; }
  /* Over the foot of the column, so that nothing moves where it comes and goes. */
  .asking { grid-area: 1 / 1 / -1 / 2; align-self: end; z-index: 2; margin: 12px 16px; border: 2px solid var(--accent); font-weight: 700; white-space: normal; box-shadow: 0 2px 10px rgb(0 0 0 / .35); }
  .ground { position: relative; z-index: 0; display: grid; grid-area: 1 / 2; min-height: 0; min-width: 0; } .map { position: relative; min-height: 0; background: var(--plain, #cfdfe8); }
  .plain { position: absolute; left: 10px; bottom: 10px; max-width: min(420px, calc(100% - 70px)); padding: 4px 8px; border-radius: 4px; background: rgb(255 255 255 / .85); color: #17202a; font-size: 12px; }
  @media (max-width: 760px) {
    .ground { grid-area: 1 / 1; } .covered .ground { grid-row: 1 / -1; } aside { position: relative; z-index: 1; grid-area: 3 / 1; border-right: 0; }
  }
</style>
