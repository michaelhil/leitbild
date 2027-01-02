// One's own controls as a file: what is written is read again, what does not fit says where and changes nothing, and the panel that saves and loads it.
import { expect, test } from 'bun:test'
import { type InHand, type Keys, deviceNames, inOwn, ownInText, ownKeys, ownMouse, ownToText, withKeysOf, worksOf } from '../src/index.ts'
import { openSetUp } from '../src/set-up.ts'
import { MadePage } from './page-made.ts'

const keys = (kind: string | undefined, works: Keys['works']): Keys => ({ label: 'My keys', ...(kind === undefined ? {} : { for: [kind] }), works, called: {} })
const loader = keys('a/loader', { 'key p': ['do dig'], 'key w': [] }), view = keys('view', { 'key t': ['-do move.turn'] }), ferry = keys('a/ferry', { 'key 1': ['do sail'] })
const mouse = { left: 'moves', flips: true, wheel: false, speed: 2 } as const, all = { keys: [loader, view], mouse, devices: { '1234:abcd': 'Side' } }
test('what is saved is read again as it was, and what is as ours is not in it', () => {
  expect(ownInText(ownToText(all))).toEqual(all); expect(ownInText(`\uFEFF${ownToText(all)}`)).toEqual(all)
  expect(JSON.parse(ownToText({ keys: [], mouse: { flips: false, wheel: false, speed: 1 }, devices: {} }))).toEqual({ form: 'controls/1' })
  expect([inOwn(all), inOwn({ keys: [loader], devices: {} }), inOwn({ keys: [], devices: {} })]).toEqual(['2 sets of keys, the mouse and the name of a device', 'keys for one kind of thing', ''])
})
test('a file that does not fit says what is wrong, and where', () => {
  const file = (more: object): string => JSON.stringify({ form: 'controls/1', ...more }), wrong = (text: string): string => { const is = ownInText(text); return 'wrong' in is ? is.wrong : 'nothing' }
  for (const [text, says] of [
    ['a picture', 'it cannot be read as a file that was saved here'], ['[]', 'another sort of file'], [JSON.stringify({ form: 'controls/2' }), 'another sort of file'],
    [file({ colour: 1 }), 'the file has “colour”'], [file({ keys: {} }), '“keys” has to be a list, and is {}'],
    [file({ keys: [loader, { ...ferry, works: { 'key 1': 'do sail' } }] }), '“key 1” in set 2 of “keys” has to be a list of what it does, and is "do sail"'],
    [file({ keys: [{ ...loader, for: [] }] }), '“for” in set 1 of “keys” has to be a list of names, and is []'], [file({ keys: [{ ...loader, called: { 'key p': 1 } }] }), 'the name of “key p” in set 1'],
    [file({ keys: [loader, loader] }), 'two sets of keys for “a/loader”'], [file({ mouse: { speed: 9 } }), '“speed” of the mouse has to be a number from 0.25 to 4, and is 9'],
    [file({ mouse: { left: 'flies' } }), '“turns” or “moves”'], [file({ devices: { '1:2': ' ' } }), 'the name of the device “1:2”'],
  ] as const) expect(wrong(text)).toContain(says)
})
test('a file changes the kinds of things it names and no other', () => {
  const mine = keys('a/loader', { 'key o': ['do dig'] }), everywhere = keys(undefined, { 'key z': ['brake'] })
  expect(withKeysOf([mine, ferry, everywhere], [loader, view])).toEqual([loader, view, ferry, everywhere])
  expect(withKeysOf([mine], [everywhere])).toEqual([mine, everywhere])
})

const hand: InHand = { ofs: ['a/loader'], works: worksOf('/loader', { dig: { means: 'm', label: 'Dig', lever: 'own 1' } }) }
const opened = (page = new MadePage()) => {
  const own = ownKeys(page.window), names = deviceNames(page.window), its = ownMouse(page.window); openSetUp({ page: page.window, hand: () => hand, called: 'Wheel loader', own, names })
  const box = page.body.all('dialog')[0]!, button = (text: string) => box.all('button').find(({ textContent }) => textContent === text)!, chooses = box.all('input').find(one => one.said.get('aria-label') === 'Load from a file')!
  const load = async (text: string, name = 'x.json'): Promise<string> => { chooses.onchange!({ currentTarget: Object.assign(chooses, { files: [new File([text], name)] }) }); await Bun.sleep(5); return box.all('p').find(({ said }) => said.get('role') === 'status')!.textContent }
  return { page, own, names, its, box, button, load, said: () => box.all('p').find(({ said }) => said.get('role') === 'status')!.textContent }
}
test('the panel saves what one has, and loads it into another browser, where it can be taken back', async () => {
  const from = opened(); expect(from.box.textContent).toContain('the names of your devices in it')
  const made = URL.createObjectURL; let given: Blob | undefined; URL.createObjectURL = (blob: Blob) => { given = blob; return 'blob:x' }
  try {
    from.button('Save to a file').click(); expect([from.said(), given]).toEqual(['There is nothing to save yet: everything is as ours.', undefined])
    from.own.change(() => [loader]), from.its.change(mouse), from.names.write('1234:abcd', 'Side'), from.button('Save to a file').click()
    expect(from.said()).toBe('Given to your browser as “my controls.json”: keys for one kind of thing, the mouse and the name of a device.')
  } finally { URL.createObjectURL = made }
  // Of a device its maker's and its model's number and the name it was given, and nothing else of this computer.
  expect(JSON.parse(await given!.text())).toEqual({ form: 'controls/1', keys: [loader], mouse, devices: { '1234:abcd': 'Side' } })
  const to = opened(); to.own.change(() => [ferry]), to.names.write('1:2', 'Mine')
  expect(await to.load(await given!.text())).toBe('Loaded from “x.json”: keys for one kind of thing, the mouse and the name of a device. What it does not name stays as it was. Its keys count here for: Wheel loader.')
  expect([to.own.read(), to.its.read(), to.names.read()]).toEqual([[loader, ferry], mouse, { '1:2': 'Mine', '1234:abcd': 'Side' }]); expect(to.box.textContent).toContain('P')
  to.button('Undo').click(); expect([to.own.read(), to.its.read().speed, to.names.read()]).toEqual([[ferry], 1, { '1:2': 'Mine' }])
})
test('a file that does not fit changes nothing, and one for something else says that it waits', async () => {
  const { own, load, button, page } = opened(); own.change(() => [loader]); const before = [...page.kept]
  expect(await load('{', 'holiday.json')).toBe('“holiday.json” changes nothing: it cannot be read as a file that was saved here.')
  expect(await load(JSON.stringify({ form: 'controls/1' }))).toBe('“x.json” changes nothing: it names no key, no mouse and no device.')
  expect([[...page.kept], button('Undo').disabled]).toEqual([before, true])
  expect(await load(ownToText({ keys: [ferry], devices: {} }))).toContain('None of its keys is for what this page shows')
  Object.assign(page.localStorage, { setItem: () => { throw new Error('full') } }); expect(await load(ownToText({ keys: [view], devices: {} }))).toContain('This browser keeps nothing of it')
})
