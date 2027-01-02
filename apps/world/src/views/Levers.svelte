<script lang="ts">
  import { type Answer, type Data, type Named, same } from '@leitbild/scenario'
  import { type HeldRequest, type Helps, type InHand, type Keys, type Moved, SHIPPED, asksSetUp, createHand, deviceNames, deviceOf, drawnOf, helpOf, keysWork, type Turn, ownKeys, padsWork, reachOf, turnOf } from '@leitbild/view'
  import { type Checklist, type Listed, type Stand, createChecklist, keysOfLine, standsOf, wordsOf } from '@leitbild/view/checklist'
  import { openSetUp } from '@leitbild/view/set-up'

  /** What can be done with what is in hand: a button for each end of each lever, with the key or the stick that does the same. A lever is held for as long as
   *  its button is, or its key; anything else is a press. What a key is for, `@leitbild/view` says, the same on every page; "Set up controls" shows it all and
   *  changes it. Folded, the buttons are gone and the keys go on. */
  const { hand, hold, request, refused = () => undefined, asked = [], about, called = 'What you have in hand', beside, lists = [], reads = () => undefined }: {
    readonly hand: InHand
    readonly hold: (component: string, action: string, sent: Named<Data>, told: (answer: Answer) => void) => HeldRequest
    readonly request: (component: string, action: string, sent?: Named<Data>) => unknown
    readonly refused?: (answer: Answer) => void
    /** Levers that wait for a hand now, as a device that asks whether somebody drives: they are there folded too. */
    readonly asked?: readonly string[]
    /** What is said of its buttons, while they are there. */
    readonly about?: string
    /** What the thing in hand is called where it is shown. */
    readonly called?: string
    /** The view that the page shows beside it: "Set up controls" has its keys too. */
    readonly beside?: InHand | undefined
    /** Lists of what has to be so, which somebody may open: none is there by itself. */
    readonly lists?: readonly Listed[]
    /** How a variable of what is in hand stands, for the lines of a list that the machine itself knows. */
    readonly reads?: (variable: string) => Stand | undefined
  } = $props()
  const FOLDED = 'levers folded', kept = ownKeys(window), names = deviceNames(window)
  /** A browser that keeps nothing has them open. */
  const wasFolded = (): boolean => { try { return localStorage.getItem(FOLDED) !== null } catch { return false } }
  let own = $state.raw<readonly Keys[]>(kept.read()), moved = $state.raw<Moved>(new Map()), hasPad = $state(false), hasTurn = $state(true), isFolded = $state(wasFolded()), closes: (() => void) | undefined
  const sets = $derived([...own, ...SHIPPED])
  // What is in hand is worked out again with each answer of the look, and is mostly the same.
  let before: InHand | undefined
  const held = $derived.by(() => (before = before !== undefined && same(before, hand) ? before : hand))
  // A button for what has a key of ours on some device, also where somebody took that key away, and for what has one of one's own. All the rest "Set up controls" has.
  const withKey = $derived(new Set(helpOf(held, undefined, SHIPPED).filter(({ controls }) => controls.length > 0).map(({ reach }) => drawnOf(reach)))), all = $derived(helpOf(held, undefined, sets))
  // Joined, a list has the keys that its lines ask for, and the buttons are gone for as long.
  let listIs = $state<'joined' | 'separate'>(), listAt = $state<HTMLElement>(), list: Checklist | undefined, listsBefore: readonly Listed[] = []
  const listed = $derived.by(() => (listsBefore = same(listsBefore, lists) ? listsBefore : lists))
  const buttons = $derived(all.filter(({ reach, controls }) => controls.length > 0 || withKey.has(drawnOf(reach)))), shown = $derived(isFolded || listIs === 'joined' ? buttons.filter(({ lever }) => asked.includes(lever)) : buttons)
  const down = $derived(new Set([...moved].flatMap(([control, far]) => { const reach = far > 0 ? reachOf(control, held, sets) : undefined; return reach === undefined ? [] : [drawnOf(reach)] })))
  /** What is written on its controls that are at hand now: of the keyboard or the controller, and of any other device. */
  const onIt = ({ controls, called }: Helps): readonly string[] => called.filter((_, n) => deviceOf(controls[n]!) !== (hasPad ? 'keyboard' : 'controller'))

  // What is down is drawn a moment later: a panel that is taken away loses the focus while the page is being changed, and then nothing it draws may change.
  const works = createHand({ opens: (...given) => hold(...given), presses: (component, action, sent) => { void request(component, action, sent) }, refused: answer => refused(answer), changed: now => { const is = new Map(now); queueMicrotask(() => { moved = is }) } })
  // The keys work it at once, wherever the focus is. Of several on a page the one has them that was used last; the others say how they get them.
  let turn: Turn | undefined, levers = $state<HTMLElement>()
  const isHere = (): boolean => turn?.has() === true, hasAny = $derived(all.some(({ controls }) => controls.length > 0))
  $effect(() => {
    if (!hasAny) return
    // It may be told while the page is being changed, as another one is taken away: then nothing that is drawn may change yet.
    const mine = turnOf(has => { if (!has) works.off(); queueMicrotask(() => { hasTurn = has }) })
    turn = mine
    return () => { turn = undefined, mine.ends() }
  })
  $effect(() => { works.by(sets) })
  $effect(() => { works.takes(held); return () => works.takes(undefined) })
  $effect(() => { const keys = keysWork(window, works, isHere, at => levers?.contains(at) === true), pads = padsWork(window, works, is => { hasPad = is }, isHere); return () => { keys(), pads() } })
  $effect(() => { const stops = kept.heard(() => { own = kept.read() }); return () => { stops(), closes?.() } })

  $effect(() => {
    if (listed.length === 0 || listAt === undefined) return
    const one = createChecklist({ page: window, lists: listed, keys: line => keysOfLine(wordsOf(line, held.ofs), held, sets, hasPad, press), knows: line => standsOf(line, held.ofs, reads), changed: () => { listIs = !one.isOpen() ? undefined : one.isJoined() ? 'joined' : 'separate' } })
    list = one, listAt.append(one.at)
    return () => { list = undefined, listIs = undefined, one.stops() }
  })
  $effect(() => { void [held, sets, hasPad]; list?.draws() })
  $effect(() => { void reads; list?.stands() })

  const setUp = (): void => { works.off(); closes = openSetUp({ page: window, hand: () => (beside === undefined ? held : { ...held, beside }), called, own: kept, names, closed: () => { closes = undefined } }) }
  const fold = (): void => { isFolded = !isFolded; works.off(); try { if (isFolded) localStorage.setItem(FOLDED, 'yes'); else localStorage.removeItem(FOLDED) } catch { /* It holds while this page is open. */ } }
  const press = ({ reach }: Helps, far: 0 | 1): void => { if (far > 0) turn?.takes(); works.moves(drawnOf(reach), far) }
  const enter = (event: KeyboardEvent, one: Helps, far: 0 | 1): void => { if (event.code !== 'Enter' || event.repeat) return; event.preventDefault(); press(one, far) }
</script>

<svelte:window onkeydown={event => { if (isHere() && asksSetUp(window, event)) event.preventDefault(), setUp() }} />
{#if all.length > 0}<div class="head quiet" class:folded={shown.length === 0}>
  {#if buttons.length > 0}<button type="button" class="icon" aria-expanded={!isFolded} title={isFolded ? 'Show the levers' : 'Fold the levers away. Their keys go on working.'} onclick={fold}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={isFolded ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg><span>{isFolded ? 'Levers' : 'Fold'}</span></button>{/if}
  <button type="button" class="icon" title="What does what, and your devices. Key: ?" onclick={setUp}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M10.1 5.3L10.4 2.5L13.6 2.5L13.9 5.3L15.5 5.9L17.5 4.2L19.8 6.5L18.1 8.5L18.7 10.1L21.5 10.4L21.5 13.6L18.7 13.9L18.1 15.5L19.8 17.5L17.5 19.8L15.5 18.1L13.9 18.7L13.6 21.5L10.4 21.5L10.1 18.7L8.5 18.1L6.5 19.8L4.2 17.5L5.9 15.5L5.3 13.9L2.5 13.6L2.5 10.4L5.3 10.1L5.9 8.5L4.2 6.5L6.5 4.2L8.5 5.9z" /></svg><span>Set up controls</span></button>
  {#if listed.length > 0}<button type="button" class="icon" aria-expanded={listIs !== undefined} title="What has to be so, line by line. It stops nothing." onclick={() => list?.opens(listIs === undefined)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5l1.5 1.5l3-3M3 12l1.5 1.5l3-3M3 18.5l1.5 1.5l3-3M11 6h10M11 12.5h10M11 19h10" /></svg><span>Checklist</span></button>{/if}
  {#if !hasAny}{:else if hasTurn}<span class="turn" title="What this has no key for moves the view.">{hasPad ? 'Your keys and the controller work this' : 'Your keys work this'}</span>{:else}<button type="button" class="icon turn" onclick={() => turn?.takes()}>{hasPad ? 'Use the keys and the controller here' : 'Use the keys here'}</button>{/if}
</div>{/if}
{#if listed.length > 0}<div class="list" bind:this={listAt}></div>{/if}
{#if shown.length > 0}<div class="levers" bind:this={levers} role="group" aria-label="What you can do">
  {#each shown as one (drawnOf(one.reach))}
    {@const isDown = down.has(drawnOf(one.reach))}
    <button type="button" class:down={isDown} class:asked={asked.includes(one.lever)} aria-pressed={one.held ? isDown : undefined} oncontextmenu={event => event.preventDefault()}
      onkeydown={event => enter(event, one, 1)} onkeyup={event => enter(event, one, 0)} onblur={() => press(one, 0)}
      onpointerdown={event => { event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); press(one, 1) }} onpointerup={() => press(one, 0)} onpointercancel={() => press(one, 0)}
    >{one.does}{#each onIt(one) as called, at (at)}{' '}<kbd>{called}</kbd>{/each}</button>
  {/each}
</div>{#if about !== undefined && !isFolded && listIs !== 'joined'}<p class="quiet about">{about}</p>{/if}{/if}

<style>
  .levers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; touch-action: none; user-select: none; }
  button { min-height: 40px; white-space: normal; } .down { border-color: var(--accent); background: var(--accent); color: var(--panel); } .asked { outline: 3px solid #e0a100; }
  kbd { margin-left: 2px; padding: 0 5px; border: 1px solid currentColor; border-radius: 3px; font: inherit; font-size: 12px; opacity: .75; }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 10px; margin-bottom: 4px; } .icon { display: inline-flex; align-items: center; gap: 4px; min-height: 28px; padding: 2px 4px; border: 0; background: none; color: inherit; font-size: 12px; }
  .list > :global(.checklist) { max-height: min(60dvh, 560px); margin-bottom: 8px; border-radius: 6px; }
  .turn { align-self: center; font-size: 12px; } button.turn { text-decoration: underline; } .about { margin: 8px 0 0; } @media (pointer: coarse) { .turn { display: none; } }
  .icon:hover { color: var(--text); } .icon svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; } @media (pointer: coarse) { .icon { min-height: 40px; } }
</style>
