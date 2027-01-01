// A key that stands twice in one list stops the whole page. So a list is keyed by its place, or by what cannot stand twice in it.
import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { faultsIn } from '../scenario/shown.ts'
import { amongOf } from '../scenario/changes.ts'

const SRC = join(import.meta.dir, '../..')
/** Names of components, ids, numbers of lines and paths in a plant's model: where they come from, each stands once. */
const ONCE = /(^|\.)(name|id|n|path)$/
/** Every other key, with why it cannot stand twice. A text that a person, an AI, a log or another service wrote is no such key: key that list by place. */
const WHY: Readonly<Record<string, string>> = {
  'ScenarioList.svelte: tag': 'the tags are counted in a Map',
  'desk.svelte: one.priority': 'the priorities come from a Set', 'desk.svelte: group.label': 'units are put under their heading in a Map',
  'OutageList.svelte: outage.of': 'the engine tries each line and unit once', 'OutageList.svelte: line.line': 'the engine tells each line once in an outage',
  'Overview.svelte: says': 'our own words, each once', 'Overview.svelte: label': 'our own words, each once', 'Remedies.svelte: says': 'our own words, each once',
  'Remedies.svelte: remedy.component': 'a new remedy takes the place of the one with the same component', 'Stages.svelte: key': 'an island and its stage',
  'Control.svelte: to': 'yes and no', 'GoOn.svelte: seconds': 'our own steps',
  "lead-controls.svelte: `${line.before ?? ''}${line.strong ?? ''}${line.text}`": 'our own sentences; those of alarms begin with the title, and no two alarms have the same',
  'lead-controls.svelte: fact.text': 'our own sentences, each about another thing', 'lead-safety.svelte: label': 'our own words, each once',
  'how-it-ran.svelte: one': 'our own lengths', 'Chart.svelte: hour.left': 'each hour lies at another place',
  'View3d.svelte: `${component} ${action}`': 'a component offers an action once', 'View3d.svelte: means': 'they come from a Set',
  'Course.svelte: idOf(one)': 'the courses are kept in a Map by it',
  'safety-functions.svelte: line': 'two lines of our own, which begin with different words',
  'ActionForm.svelte: one': 'amongOf gives each once', 'ListField.svelte: one': 'amongOf gives each once', 'AskAI.svelte: each': 'names of roles', 'AskPanel.svelte: question': 'our own questions, each once',
  'alarms.svelte: unit': 'the units come from a Set', 'alarms.svelte: key': 'the alarms of several units are kept in a Map by it',
  'ComponentCard.svelte: engine': 'the engines are kept in a Map', 'PanelOf.svelte: engine': 'the engines are kept in a Map', 'ComponentCard.svelte: action': 'names of actions',
  'GoBack.svelte: to': 'the times come from a Set', 'LargePanels.svelte: one': 'our own places', 'Legend.svelte: `${sign} ${colour} ${says}`': 'eachOnce gives each once',
  'Roles.svelte: who': 'an agent has a role once', 'SessionPage.svelte: sentence': 'they come from a Set', 'SessionPage.svelte: lot.code': 'the lots are kept in a Map',
  'Speed.svelte: each': 'the speeds come from a Set',
  'AllLimits.svelte: title': 'our own words, each once', 'AllOfYours.svelte: under': 'each that was ticked is asked for once', 'WhoIsIn.svelte: each.may': 'our own words and names of roles',
  'YourBin.svelte: one.under': 'the server tells all numbers of a name as one', 'YourList.svelte: value': 'our own words, each once', 'YourList.svelte: one.under': 'the server tells all numbers of a name as one',
  'Levers.svelte: drawnOf(one.reach)': 'a thing that can be done and one of its ends', 'ListedLevers.svelte: one': 'the test gives each once',
  'Report.svelte: `${medium.format} ${medium.url}`': 'mediaOf keeps them in a Map by it',
}
/** The heads of the lists in the text of a page, as "{#each … as one (one.name)}". */
const listsIn = (page: string): readonly string[] => [...page.matchAll(/\{#each /g)].map(({ index }) => {
  let deep = 0, end = index
  do { deep += page[end] === '{' ? 1 : page[end] === '}' ? -1 : 0; end += 1 } while (deep > 0 && end < page.length)
  return page.slice(index, end)
})
const isByPlace = (key: string, place: string | undefined): boolean => place !== undefined && new RegExp(`(^|[^\\w.])${place}$`).test(key)

test('every keyed list has its place as its key, a name, or one that is known to stand once', async () => {
  const unknown: string[] = []
  let many = 0
  // Each folder by itself: with a "/" inside the braces the search finds nothing.
  for (const file of ['world/src/views', 'world/src/engines', 'leitbild/src/scenario-page'].flatMap(folder => [...new Bun.Glob(`${folder}/**/*.svelte`).scanSync({ cwd: join(SRC, '../..') })])) {
    for (const list of listsIn(await Bun.file(join(SRC, '../..', file)).text())) {
      const [, place, key] = / as .*?(?:, (\w+))? \((.*)\)\}$/s.exec(list) ?? []
      if (key === undefined) continue
      many += 1
      const known = `${file.split(/[\\/]/).at(-1)}: ${key}`
      if (!isByPlace(key, place) && !ONCE.test(key) && !Object.hasOwn(WHY, known)) unknown.push(known)
    }
  }
  expect(many).toBeGreaterThan(100)
  expect(unknown).toEqual([])
})
test('a fault that two roles are told is one fault, and data that a definition names twice is offered once', () => {
  const fault = { component: '/plant', why: 'this engine stands' }, other = { component: '/plant', why: 'another thing' }
  expect(faultsIn([{ faults: [fault] }, { faults: [fault, other] }])).toEqual([fault, other])
  expect(amongOf({ means: 'A number.', sort: 'text', 'one of': ['1', '2', '1'] })).toEqual(['1', '2'])
})
