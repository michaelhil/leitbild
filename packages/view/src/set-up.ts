// "Set up controls": what does what, and the devices that are there. One panel in plain DOM for every page that has something in hand, with a session or none.
// It is given the hand and tells what it changed through one's own keys; it asks for nothing and moves nothing. While it is open the page sends nothing:
// whoever reads keys and devices leaves them alone while a dialog is open (`hand.ts`), and the page lets go of everything before it opens this one.
import { type Device, type DeviceNames, type OwnKeys, controlOn, devicesMoved, devicesOf, sinceRest } from './hand.ts'
import { type Helps, type InHand, type Keys, type Reach, SHIPPED, calledOf, controlOf, deviceOf, handWith, helpOf, reachOf, withControl, wordOf } from './levers.ts'
import { type Mouse, type OwnMouse, OUR_MOUSE, SPEEDS, ownMouse } from './mouse.ts'
import { inOwn, kindOf, ownInText, ownToText, withKeysOf } from './own-file.ts'

export type SetUp = {
  readonly page: Window
  /** What is in hand now, and what it is called ("Wheel loader"). `view`: what the view beside it is called. */
  readonly hand: () => InHand; readonly called: string; readonly view?: string
  /** One sentence under what is in hand. */
  readonly note?: string
  /** The sets in the order in which this page asks them, after one's own. */
  readonly sets?: readonly Keys[]
  /** What the page does with keys of its own. They are told, and cannot be given to anything else. */
  readonly besides?: readonly { readonly does: string; readonly controls: readonly string[] }[]
  readonly own: OwnKeys; readonly names: DeviceNames
  /** How the mouse turns this page's view. `left`: what a drag with the left button does as we have it; left out: a drag does only one thing here. */
  readonly mouse?: { readonly own: OwnMouse; readonly left?: 'turns' | 'moves' }
  /** A control of the page that opened it, which closes it too, so that a controller alone is enough. */
  readonly closesOn?: string
  readonly closed?: () => void
}
const LOOK = `
.set-up { box-sizing: border-box; width: min(760px, 100vw - 24px); max-height: min(86vh, 800px); padding: 0; overflow: hidden; border: 1px solid var(--edge, #ffffff2b); border-radius: 12px; background: var(--panel, #121c17); color: var(--text, #fff); font: 14px/1.4 system-ui, sans-serif; }
.set-up[open] { display: flex; flex-direction: column; } .set-up::backdrop { background: #0007; } .set-up > header, .set-up > footer { padding: 12px 16px; } .set-up > main { flex: 1 1 auto; overflow: auto; scrollbar-color: var(--edge, #ffffff2b) transparent; padding: 0 16px; overscroll-behavior: contain; }
.set-up h2, .set-up h3, .set-up p { margin: 0; } .set-up h2 { font-size: 18px; } .set-up h3 { padding: 12px 0 4px; font-size: 14px; } .set-up .quiet { color: var(--quiet, #ffffffb3); font-size: 13px; }
.set-up button, .set-up input { box-sizing: border-box; min-height: 32px; padding: 2px 12px; border: 1px solid var(--edge, #ffffff2b); border-radius: 6px; background: transparent; color: inherit; font: inherit; } .set-up button { cursor: pointer; } .set-up button:disabled { opacity: .45; cursor: default; }
.set-up button:hover:enabled { border-color: currentColor; } .set-up :focus-visible { outline: 2px solid var(--accent, #ffc94d); outline-offset: 1px; } .set-up .line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .set-up .far { margin-left: auto; } .set-up [role=status] { min-height: 1.4em; padding-top: 4px; } .set-up input { flex: 1 1 16em; max-width: 26em; }
.set-up [role=tablist] { margin-top: 10px; border-bottom: 1px solid var(--edge, #ffffff2b); } .set-up [role=tab] { border: 0; border-bottom: 3px solid transparent; border-radius: 0; } .set-up [role=tab][aria-selected=true] { border-color: var(--accent, #ffc94d); font-weight: 600; }
.set-up .row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(96px, auto) minmax(140px, auto); align-items: center; gap: 4px 8px; padding: 4px 6px; border-bottom: 1px solid var(--edge, #ffffff2b); } .set-up .row.down { background: var(--accent, #ffc94d); color: var(--panel, #121c17); } .set-up .row.waits { outline: 2px solid var(--accent, #ffc94d); outline-offset: -2px; }
.set-up .row.waits { grid-template-columns: minmax(0, 1fr); } .set-up .heads { padding-bottom: 0; } .set-up .none { opacity: .55; } .set-up section { padding-bottom: 12px; }
.set-up .choice { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 12px; padding: 8px 6px; border-bottom: 1px solid var(--edge, #ffffff2b); } .set-up [aria-pressed=true] { border-color: var(--accent, #ffc94d); background: var(--accent, #ffc94d); color: var(--panel, #121c17); } .set-up > footer { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; } .set-up > footer p { flex: 1 1 18em; } .set-up input[type=range] { flex: 0 1 200px; padding: 0; border: 0; accent-color: var(--accent, #ffc94d); }
.set-up .what { flex: 1 1 100%; min-height: 1.4em; } .set-up .ends { gap: 4px; padding-top: 6px; } .set-up .end { min-width: 2.2em; box-sizing: border-box; padding: 2px 6px; border: 1px solid var(--edge, #ffffff2b); border-radius: 6px; text-align: center; font-size: 12px; } .set-up .end.down { border-color: var(--accent, #ffc94d); background: var(--accent, #ffc94d); color: var(--panel, #121c17); }
.set-up .way { position: relative; width: 84px; height: 22px; border: 1px solid var(--edge, #ffffff2b); border-radius: 6px; font-size: 11px; line-height: 20px; text-align: center; } .set-up .way i { position: absolute; top: 1px; bottom: 1px; width: 4px; margin-left: -2px; border-radius: 2px; background: var(--accent, #ffc94d); }
@media (pointer: coarse) { .set-up button, .set-up input { min-height: 44px; } } @media (max-width: 560px) { .set-up .choice { grid-template-columns: minmax(0, 1fr); } .set-up .row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .set-up .row > :first-child { grid-column: 1 / -1; } .set-up .heads { display: none; } }`
/** A speed beside ours, in words. */
const inTimes = (speed: number): string => (speed === 1 ? 'as ours' : `${Number(speed.toPrecision(2))} times as fast`)
/** ms: how often the devices are read while it is open. */
const EACH = 50

/** Opens it. It is closed by Escape, by its button, or by what is given back. */
export const openSetUp = ({ page, hand, called: thing, view = 'The view', note, sets = SHIPPED, besides = [], own, names, mouse, closesOn, closed }: SetUp): (() => void) => {
  const { document } = page
  const h = <K extends keyof HTMLElementTagNameMap>(tag: K, more: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: readonly (Node | string)[]): HTMLElementTagNameMap[K] => { const one = Object.assign(document.createElement(tag), more); one.append(...kids); return one }
  const button = (text: string, press: () => void, more: Partial<HTMLButtonElement> = {}): HTMLButtonElement => h('button', { type: 'button', textContent: text, onclick: press, ...more })
  let tab: 'keys' | 'mouse' | 'devices' = 'keys', waits: Helps | undefined, said = '', rest = sinceRest(), shape = '', isClosing = false
  const closing = sinceRest()
  const undo: (() => void)[] = [], rows = new Map<string, HTMLElement>(), keysDown = new Set<string>(), box = h('dialog', { className: 'set-up' }), main = h('main'), word = h('p')
  box.setAttribute('aria-label', 'Set up controls'), word.setAttribute('role', 'status')
  const all = (): readonly Keys[] => [...own.read(), ...sets], there = (): readonly Device[] => devicesOf([...page.navigator.getGamepads()])
  const nameOf = (one: Device): string => names.read()[one.id] ?? one.called
  /** What is written on a button that no list names. */
  const writtenOn = (control: string): string | undefined => { const [id, at] = control.split(' button '), one = at === undefined ? undefined : there().find(each => each.id === id); return one === undefined ? undefined : `${nameOf(one)} ${at}` }
  const isSame = (one: Reach | undefined, other: Reach | undefined): boolean => one !== undefined && other !== undefined && wordOf(one) === wordOf(other)
  const does = ({ work, end }: Reach): string => work.says[end]

  const begins = (one: Helps): void => { waits = one, said = '', rest = sinceRest(), draw(`${wordOf(one.reach)} leaves`) }
  const leaves = (): void => { const at = waits === undefined ? '' : wordOf(waits.reach); waits = undefined, draw(`${at} keyboard`) }
  /** Takes back the last change that is not taken back yet. */
  const back = (): void => { undo.pop()?.(), said = 'Taken back.', waits = undefined, draw('back') }
  const gives = (reach: Reach, control: string): void => {
    const now = hand(), called = calledOf(control, all()), pages = besides.find(one => one.controls.includes(control)), before = reachOf(control, now, all()), its = handWith(now, reach.work)
    const keyed = writtenOn(control) ?? called, at = `${wordOf(reach)} keyboard`
    waits = undefined
    if (pages !== undefined) { said = `${keyed} belongs to this page: ${pages.does}. Choose another one.`; return draw(at) }
    if (isSame(before, reach)) { said = `${keyed} does that already.`; return draw(at) }
    // The view has only what is in hand leaves it: a key that the machine has goes on working the machine.
    if (its !== now && before !== undefined && handWith(now, before.work) === now) { said = `${keyed} is taken by ${thing}: ${does(before)}. Give that another key first.`; return draw(at) }
    undo.push(own.change(mine => withControl(mine, its, reach, control, writtenOn(control))))
    const lost = before === undefined ? undefined : helpOf(now, undefined, all()).find(one => isSame(one.reach, before))
    said = `${keyed}: ${does(reach)}.${lost === undefined ? '' : ` Until now it was “${lost.does}”${lost.controls.length === 0 ? ', which has no key now' : `, which is still on ${lost.called.join(' and ')}`}.`}`
    draw(at)
  }
  const takesAway = (one: Helps): void => {
    const controls = one.controls, its = handWith(hand(), one.reach.work)
    if (controls.length > 0) undo.push(own.change(mine => controls.reduce((keys, control) => withControl(keys, its, undefined, control), mine)))
    said = `No key for “${one.does}” now.`, leaves()
  }
  const oursAgain = (its: InHand): void => { const [kind] = its.ofs; undo.push(own.change(mine => mine.filter(one => one.for !== undefined && one.for[0] !== kind))), said = 'All keys are ours again.', draw('back') }

  const isOfKeyboard = (control: string): boolean => deviceOf(control) === 'keyboard' || deviceOf(control) === 'mouse'
  const row = (one: Helps): HTMLElement => {
    const id = wordOf(one.reach), isWaiting = waits !== undefined && isSame(waits.reach, one.reach)
    const at = (made: HTMLButtonElement, place: string): HTMLButtonElement => { made.dataset.at = `${id} ${place}`; return made }
    const cell = (place: string, controls: readonly string[]): HTMLButtonElement => {
      const text = controls.map(control => one.called[one.controls.indexOf(control)]!).join(' or '), made = at(button(text === '' ? '–' : text, () => begins(one), { className: text === '' ? 'none' : '' }), place)
      made.setAttribute('aria-label', `${one.does}, ${place}: ${text === '' ? 'none' : text}. Change it`)
      return made
    }
    const made = isWaiting
      ? h('div', { className: 'row waits' }, h('strong', {}, `Press the key or the button for “${one.does}”.`), h('div', { className: 'line' }, ...one.controls.length === 0 ? [] : [button(one.controls.length === 1 ? 'Take its key away' : 'Take its keys away', () => takesAway(one))], at(button('Leave it as it is', leaves), 'leaves')))
      : h('div', { className: 'row' }, h('span', {}, one.does), cell('keyboard', one.controls.filter(isOfKeyboard)), cell('controller', one.controls.filter(control => !isOfKeyboard(control))))
    rows.set(id, made)
    return made
  }
  const group = (its: InHand, title: string, all: readonly Helps[], note?: string): readonly HTMLElement[] => {
    const isOwn = own.read().some(one => one.for === undefined || one.for[0] === its.ofs[0])
    return [h('section', {}, h('div', { className: 'line' }, h('h3', {}, title), ...(isOwn ? [button('All as ours', () => oursAgain(its), { className: 'far' })] : [])), ...(note === undefined ? [] : [h('p', { className: 'quiet' }, note)]),
      h('div', { className: 'row heads quiet' }, h('span', {}, 'What it does'), h('span', {}, 'Keyboard'), h('span', {}, 'Controller')), ...all.map(row))]
  }
  const whatDoesWhat = (): readonly HTMLElement[] => {
    const now = hand(), help = helpOf(now, undefined, all()), { beside } = now, ofView = help.filter(one => handWith(now, one.reach.work) !== now)
    return [...(now.works.length === 0 ? [] : group(now, thing, help.filter(one => handWith(now, one.reach.work) === now), note)),
      ...(beside === undefined ? [] : group(beside, view, ofView, now.works.length === 0 ? undefined : `The view has the keys that are left: what ${thing} uses comes first.`)),
      ...(besides.length === 0 ? [] : [h('section', {}, h('h3', {}, 'Always the same on this page'), ...besides.map(one => h('div', { className: 'row' }, h('span', {}, one.does), h('span', { className: 'quiet' }, one.controls.filter(isOfKeyboard).map(control => calledOf(control, sets)).join(' or ')), h('span', { className: 'quiet' }, one.controls.filter(control => !isOfKeyboard(control)).map(control => calledOf(control, sets)).join(' or ')))))])]
  }
  type Live = { readonly ends: readonly HTMLElement[]; readonly ways: readonly HTMLElement[]; readonly what: HTMLElement; readonly were: boolean[] }
  let live: readonly Live[] = []
  const devices = (): readonly HTMLElement[] => {
    const made = there().map((one, n) => {
      const name = h('input', { value: nameOf(one), onchange: event => {
        names.write(one.id, (event.currentTarget as HTMLInputElement).value)
        // The name is written on its buttons too.
        own.change(mine => mine.map(keys => ({ ...keys, called: Object.fromEntries(Object.entries(keys.called).map(([control, was]) => [control, deviceOf(control) === one.id ? writtenOn(control) ?? was : was])) })))
      } })
      name.dataset.at = `name ${n}`, name.setAttribute('aria-label', 'Its name')
      const ends = one.buttons.map((_, at) => { const control = controlOn(one, at); return h('span', { className: 'end' }, one.known && control !== undefined ? calledOf(control, sets) : String(at + 1)) }), ways = one.axes.map((_, at) => h('i')), what = h('p', { className: 'what quiet' }, 'Press a button on it to see what it does.'), were = one.buttons.map(({ pressed }) => pressed)
      const kind = one.known ? 'Works everything, as every controller does.' : 'Every button can be given to anything, under “What does what”. Its levers are shown here and work nothing yet.'.concat(one.buttons.length === 32 ? ' A browser shows 32 buttons of a device at most: it may have more.' : '')
      return { live: { ends, ways, what, were }, element: h('section', {}, h('div', { className: 'line' }, h('h3', {}, `Device ${n + 1}`), name, h('p', { className: 'quiet' }, kind)), h('div', { className: 'line ends' }, ...ends), h('div', { className: 'line ends' }, ...ways.map((way, at) => h('span', { className: 'way' }, String(at + 1), way))), what) }
    })
    live = made.map(one => one.live)
    return [h('p', { className: 'quiet' }, made.length === 0 ? 'No controller is seen yet. Press a button on it: a browser shows a controller, a stick or a panel only after that.' : 'Is one missing? Press a button on it: a browser shows a device only after that.'), ...made.map(one => one.element), h('p', { className: 'quiet' }, 'Keyboard and mouse are always there.')]
  }
  const mouseChoices = ({ own: its, left }: NonNullable<SetUp['mouse']>): readonly HTMLElement[] => {
    const now = its.read(), gets = (to: Mouse, what: string): void => { const before = its.read(); its.change(to), undo.push(() => its.change(before)), said = what, draw() }, sets = (to: Partial<Mouse>, what: string): void => gets({ ...its.read(), ...to }, what)
    const choice = (does: string, all: readonly (readonly [string, boolean, () => void])[], at: string): HTMLElement => h('div', { className: 'choice' }, h('span', {}, does), h('div', { className: 'line', role: 'group', ariaLabel: does }, ...all.map(([text, is, press], n) => { const one = button(text, press); one.setAttribute('aria-pressed', String(is)), one.dataset.at = `${at} ${n}`; return one })))
    const isTurning = (now.left ?? left) === 'turns', speed = h('input', { type: 'range', min: String(Math.log2(SPEEDS[0])), max: String(Math.log2(SPEEDS[1])), step: '0.25', value: String(Math.log2(now.speed)), onchange: event => { const to = 2 ** Number((event.currentTarget as HTMLInputElement).value); sets({ speed: to }, `The mouse turns the view ${inTimes(to)}.`) } })
    speed.setAttribute('aria-label', 'How fast the mouse turns the view'), speed.dataset.at = 'speed'
    const isOurs = JSON.stringify(now) === JSON.stringify(OUR_MOUSE)
    return [h('section', {}, h('div', { className: 'line' }, h('h3', {}, 'With the mouse'), ...(isOurs ? [] : [button('All as ours', () => gets(OUR_MOUSE, 'The mouse is ours again.'), { className: 'far' })])),
      ...(left === undefined ? [] : [choice('Drag with the left button', [['Turns the view', isTurning, () => sets({ left: 'turns' }, 'The left button turns, the right one moves.')], ['Moves along', !isTurning, () => sets({ left: 'moves' }, 'The left button moves, the right one turns.')]], 'left')]),
      choice('Drag up and down', [['As usual', !now.flips, () => sets({ flips: false }, 'Up and down as usual.')], ['The other way round', now.flips, () => sets({ flips: true }, 'Up and down the other way round.')]], 'flips'),
      choice('Wheel', [['As usual', !now.wheel, () => sets({ wheel: false }, 'The wheel as usual.')], ['The other way round', now.wheel, () => sets({ wheel: true }, 'The wheel the other way round.')]], 'wheel'),
      h('div', { className: 'choice' }, h('span', {}, 'How fast'), h('div', { className: 'line' }, speed, h('span', { className: 'quiet' }, inTimes(now.speed)))),
      h('p', { className: 'quiet' }, 'It holds for every view of this site, in this browser. The buttons of the mouse itself stay with the page: a click chooses.'))]
  }
  /** One's mouse holds for a whole site, also where this page's view is turned by none. */
  const itsMouse = mouse?.own ?? ownMouse(page)
  const saves = (): void => {
    const its = { keys: own.read(), mouse: itsMouse.read(), devices: names.read() }, what = inOwn(its)
    waits = undefined
    if (what === '') said = 'There is nothing to save yet: everything is as ours.'
    else {
      const link = h('a', { href: URL.createObjectURL(new Blob([ownToText(its)], { type: 'application/json' })), download: 'my controls.json' })
      link.click(), page.setTimeout(() => URL.revokeObjectURL(link.href), 10_000), said = `Given to your browser as “my controls.json”: ${what}.`
    }
    draw('saves')
  }
  const loads = async (file: File): Promise<void> => {
    const at = `“${file.name}”`, text = await file.text().catch(() => undefined), its = text === undefined ? { wrong: 'this browser cannot read it' } : ownInText(text)
    if (!box.isConnected) return
    waits = undefined
    if ('wrong' in its) { said = `${at} changes nothing: ${its.wrong}.`; return draw('loads') }
    const what = inOwn(its), now = hand(), here = [now, ...(now.beside === undefined ? [] : [now.beside])].filter(one => one.ofs[0] !== undefined && one.works.length > 0), before = { mouse: itsMouse.read(), devices: names.read() }
    if (what === '') { said = `${at} changes nothing: it names no key, no mouse and no device.`; return draw('loads') }
    const keysBack = own.change(mine => withKeysOf(mine, its.keys))
    if (its.mouse !== undefined) itsMouse.change(its.mouse)
    names.all({ ...before.devices, ...its.devices })
    undo.push(() => { keysBack(), itsMouse.change(before.mouse), names.all(before.devices) })
    const for_ = here.filter(one => its.keys.some(set => set.for === undefined || one.ofs.includes(kindOf(set)!))).map(one => (one === now ? thing : view))
    said = `Loaded from ${at}: ${what}. What it does not name stays as it was.${its.keys.length === 0 ? '' : for_.length === 0 ? ' None of its keys is for what this page shows: they wait for what they are for.' : ` Its keys count here for: ${for_.join(', ')}.`}${own.isKept() ? '' : ' This browser keeps nothing of it: it holds until this page is closed.'}`
    draw('loads')
  }
  const chooses = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: event => { const from = event.currentTarget as HTMLInputElement, file = from.files?.[0]; if (file !== undefined) void loads(file).finally(() => { from.value = '' }) } })
  const shapeOf = (all: readonly Device[]): string => all.map(one => `${one.id} ${one.buttons.length} ${one.axes.length}`).join('\n')
  const draw = (focus = (document.activeElement as HTMLElement | null)?.dataset?.at): void => {
    rows.clear(), live = [], shape = shapeOf(there()), word.textContent = said
    main.replaceChildren(...(tab === 'keys' ? whatDoesWhat() : tab === 'mouse' ? mouseChoices(mouse!) : devices()))
    for (const [one, is] of [[keysTab, 'keys'], [mouseTab, 'mouse'], [devicesTab, 'devices']] as const) one.setAttribute('aria-selected', String(tab === is))
    undoes.disabled = undo.length === 0
    // What had the focus is made anew: it stays on the same place, so that the keyboard alone is enough.
    const at = focus === undefined ? undefined : [...box.querySelectorAll<HTMLElement>('[data-at]')].find(one => one.dataset.at === focus)
    at?.focus()
  }
  const opens = (which: typeof tab) => (): void => { tab = which, waits = undefined, said = '', draw() }
  const keysTab = button('What does what', opens('keys')), mouseTab = button('Mouse', opens('mouse')), devicesTab = button('Devices', opens('devices')), undoes = button('Undo', back)
  for (const one of [keysTab, mouseTab, devicesTab]) one.setAttribute('role', 'tab')
  undoes.dataset.at = 'back'
  const savesIt = button('Save to a file', saves), loadsIt = button('Load from a file', () => chooses.click())
  savesIt.dataset.at = 'saves', loadsIt.dataset.at = 'loads', chooses.setAttribute('aria-label', 'Load from a file')

  /** What is pressed now is lit in the list: so one tries a key without moving anything. */
  const lights = (moved: Iterable<readonly [string, number]>): void => {
    const now = hand(), keys = all(), lit = new Set([...[...keysDown].map(control => [control, 1] as const), ...moved].flatMap(([control, far]) => { const reach = far > 0 ? reachOf(control, now, keys) : undefined; return reach === undefined ? [] : [wordOf(reach)] }))
    for (const [id, one] of rows) one.classList.toggle('down', lit.has(id))
  }
  const typed = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.code === 'Tab' || /^(Shift|Control|Alt|Meta)(Left|Right)$/.test(event.code)) return
    if (waits === undefined) { if ((event.target as Element | null)?.tagName !== 'INPUT') keysDown.add(controlOf(event.code)), lights([]); return }
    event.preventDefault(), event.stopPropagation()
    if (event.repeat) return
    if (event.code === 'Escape') leaves(); else gives(waits.reach, controlOf(event.code))
  }
  const up = (event: KeyboardEvent): void => { keysDown.delete(controlOf(event.code)) }
  const every = page.setInterval(() => {
    const now = there(), moved = devicesMoved(now)
    const closes = closesOn === undefined || waits !== undefined ? 0 : closing.of(moved).get(closesOn) ?? 0
    // When it is let go, or the page would hear it as another press that opens.
    if (closes > 0) isClosing = true; else if (isClosing) return box.close()
    if (waits !== undefined) { const pressed = [...rest.of(moved)].find(([, far]) => far > 0.5); if (pressed !== undefined) return gives(waits.reach, pressed[0]) }
    if (tab === 'keys') return lights(moved)
    if (tab === 'mouse') return
    // One came or went: what somebody writes at this moment is not taken from under their hands.
    if (shapeOf(now) !== shape) { if (document.activeElement?.tagName !== 'INPUT') draw(); return }
    now.forEach((one, n) => {
      const { ends, ways, what, were } = live[n]!, at = one.buttons.findIndex(({ pressed }, at) => pressed && were[at] !== true), control = at < 0 ? undefined : controlOn(one, at), reach = control === undefined ? undefined : reachOf(control, hand(), all())
      one.buttons.forEach(({ pressed }, at) => { were[at] = pressed, ends[at]!.classList.toggle('down', pressed) }), one.axes.forEach((far, at) => { ways[at]!.style.left = `${(Math.max(-1, Math.min(1, far)) + 1) * 50}%` })
      // What was pressed last, and not a switch that stands on.
      if (at >= 0) what.textContent = `${ends[at]!.textContent}: ${reach === undefined ? 'nothing yet' : does(reach)}`
    })
  }, EACH)
  const stops = own.heard(() => { if (waits === undefined) draw() })
  const close = (): void => { page.clearInterval(every), page.removeEventListener('keydown', typed, true), page.removeEventListener('keyup', up, true), stops(), box.remove(), closed?.() }
  box.append(h('style', {}, LOOK), h('header', {}, h('div', { className: 'line' }, h('h2', {}, 'Set up controls'), Object.assign(undoes, { className: 'far' }), button('Close', () => box.close())), word, h('div', { className: 'line', role: 'tablist' }, keysTab, ...(mouse === undefined ? [] : [mouseTab]), devicesTab)), main,
    h('footer', {}, h('p', { className: 'quiet' }, 'We send nothing while this is open. Your keys are kept in this browser and hold for everything of the same kind. A file you save has your keys, your mouse and the names of your devices in it.'), h('div', { className: 'line' }, savesIt, loadsIt, chooses)))
  box.addEventListener('close', close, { once: true }), page.addEventListener('keydown', typed, true), page.addEventListener('keyup', up, true)
  document.body.append(box), draw(), box.showModal()
  return () => { if (box.isConnected) box.close() }
}
