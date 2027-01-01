<script lang="ts">
  import { type Answer, type Data, type Named, same } from '@leitbild/scenario'
  import { CONTROLLER, type HeldRequest, type Helps, type InHand, KEYBOARD, type Keys, type Moved, type Reach, SHIPPED, controlOf, createHand, drawnOf, helpOf, keysWork, ownKeys, padMoved, padsWork, reachOf, withControl } from '@leitbild/view'

  /** What can be done with what is in hand: a button for each end of each lever, with the key or the stick that does the same. A lever is held for as long as
   *  its button is, or its key; anything else is a press. What a key is for, `@leitbild/view` says, the same on every page. Here a key is changed too: press
   *  what you want to change, then the key that shall do it. */
  const { hand, hold, request, refused = () => undefined, asked = [], within }: {
    readonly hand: InHand
    readonly hold: (component: string, action: string, sent: Named<Data>, told: (answer: Answer) => void) => HeldRequest
    readonly request: (component: string, action: string, sent?: Named<Data>) => unknown
    readonly refused?: (answer: Answer) => void
    /** Levers that wait for a hand now, as a device that asks whether somebody drives. */
    readonly asked?: readonly string[]
    /** Where a page has several of these: the keys are for this one only while what has the focus lies in here. */
    readonly within?: HTMLElement | undefined
  } = $props()
  const kept = ownKeys(() => localStorage)
  let own = $state.raw<readonly Keys[]>(kept.read()), moved = $state.raw<Moved>(new Map()), hasPad = $state(false), changes = $state(false), waits = $state.raw<Helps>()
  const sets = $derived([...own, ...SHIPPED]), device = $derived(hasPad ? CONTROLLER : KEYBOARD)
  // What is in hand is worked out again with each answer of the look, and is mostly the same.
  let before: InHand | undefined
  const held = $derived.by(() => (before = before !== undefined && same(before, hand) ? before : hand))
  const all = $derived(helpOf(held, device, sets)), shown = $derived(changes ? all : all.filter(({ controls }) => controls.length > 0))
  const isDown = (one: Helps): boolean => [...moved].some(([control, far]) => { const reach = far > 0 ? reachOf(control, held, sets) : undefined; return reach !== undefined && drawnOf(reach) === drawn(one) })
  const reachFor = ({ lever, does }: Helps): Reach | undefined => { const work = held.works.find(one => one.lever === lever && one.says.includes(does)); return work === undefined ? undefined : { work, end: work.says[1] === does ? 1 : 0 } }
  const drawn = (one: Helps): string => { const reach = reachFor(one); return reach === undefined ? '' : drawnOf(reach) }

  // What is down is drawn a moment later: a panel that is taken away loses the focus while the page is being changed, and then nothing it draws may change.
  const works = createHand({ opens: (...given) => hold(...given), presses: (component, action, sent) => { void request(component, action, sent) }, refused: answer => refused(answer), changed: now => { const is = new Map(now); queueMicrotask(() => { moved = is }) } })
  const isHere = (): boolean => !changes && (within === undefined || within.contains(document.activeElement))
  $effect(() => { works.by(sets) })
  $effect(() => { works.takes(held); return () => works.takes(undefined) })
  $effect(() => { const keys = keysWork(window, works, isHere), pads = padsWork(window, works, is => { hasPad = is }, isHere); return () => { keys(), pads() } })
  $effect(() => { const element = within, left = (event: FocusEvent): void => { if (!element!.contains(event.relatedTarget as Node | null)) works.off() }; element?.addEventListener('focusout', left); return () => element?.removeEventListener('focusout', left) })

  const choose = (now: readonly Keys[]): void => { own = now; kept.write(now) }
  /** The next key or button that is pressed does what was chosen. */
  const given = (control: string): void => { const reach = waits === undefined ? undefined : reachFor(waits); if (reach !== undefined) choose(withControl(own, held, reach, control)); waits = undefined }
  const onKey = (event: KeyboardEvent): void => {
    if (waits === undefined || event.repeat || ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'Tab'].includes(event.code)) return
    event.preventDefault(), event.stopPropagation()
    if (event.code === 'Escape') waits = undefined; else given(controlOf(event.code))
  }
  $effect(() => {
    if (waits === undefined) return
    // What is down already is not meant.
    const now = (): readonly string[] => [...navigator.getGamepads()].flatMap(pad => (pad?.mapping === 'standard' ? [...padMoved(pad)].filter(([, far]) => far > 0.5).map(([control]) => control) : [])), was = now()
    const every = setInterval(() => { const control = now().find(one => !was.includes(one)); if (control !== undefined) given(control) }, 50)
    return () => clearInterval(every)
  })
  const press = (one: Helps, down: boolean): void => { if (changes) { if (down) waits = one } else { works.moves(drawn(one), down ? 1 : 0) } }
  const enter = (event: KeyboardEvent, one: Helps, down: boolean): void => { if (event.code !== 'Enter' || event.repeat || changes) return; event.preventDefault(); press(one, down) }
</script>

<svelte:window onkeydowncapture={onKey} />
<div class="levers" role="group" aria-label="What you can do">
  {#each shown as one, at (at)}
    <button type="button" class:down={isDown(one)} class:asked={asked.includes(one.lever)} class:waits={waits !== undefined && same(waits, one)} aria-pressed={one.held ? isDown(one) : undefined} oncontextmenu={event => event.preventDefault()}
      onkeydown={event => enter(event, one, true)} onkeyup={event => enter(event, one, false)} onblur={() => press(one, false)} onclick={() => { if (changes) waits = one }}
      onpointerdown={event => { event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); press(one, true) }} onpointerup={() => press(one, false)} onpointercancel={() => press(one, false)}
    >{one.does}{#each one.called as called, at (at)}{' '}<kbd>{called}</kbd>{/each}{#if changes && one.called.length === 0}{' '}<span class="quiet">no key</span>{/if}</button>
  {/each}
</div>
{#if all.length > 0}
  <p class="quiet" aria-live="polite">{#if waits !== undefined}Press the key or the button for “{waits.does}”. Escape: leave it.{:else if changes}Press what you want to change.{/if}
    <button type="button" class="link" onclick={() => { changes = !changes; waits = undefined; works.off() }}>{changes ? 'Done' : 'Change keys'}</button>
    {#if changes && own.length > 0}<button type="button" class="link" onclick={() => { waits = undefined; choose([]) }}>All as they were</button>{/if}</p>
{/if}

<style>
  .levers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; touch-action: none; user-select: none; }
  button { min-height: 40px; white-space: normal; } .down { border-color: var(--accent); background: var(--accent); color: var(--panel); } .waits { outline: 3px solid var(--accent); } .asked { outline: 3px solid #e0a100; }
  kbd { margin-left: 2px; padding: 0 5px; border: 1px solid currentColor; border-radius: 3px; font: inherit; font-size: 12px; opacity: .75; }
  p { margin: 6px 0 0; font-size: 12px; } .link { min-height: 0; padding: 0 2px; border: 0; background: none; color: inherit; font-size: inherit; text-decoration: underline; }
</style>
