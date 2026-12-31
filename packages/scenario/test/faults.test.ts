// Every fault the forms name is refused, with words that say what is wrong and where: one test for each.
import { expect, test } from 'bun:test'
import {
  type Checked, checkAnswer, checkData, checkDefinition, checkLine, checkMessage, checkSeen, checkSent, checkUse, fullName,
} from '../src/index.ts'
import { checkAgent, checkAt, checkComponentName, checkDefinitionName, checkRole, checkSession, checkSpec, checkVisuals, checkWritten } from './parts.ts'

const pump = { form: 'definition/1', name: 'pwr/pump', means: 'A pump.' }
const line = { n: 1, time: 0, component: '/plant/unit/rcp-a' }
const request = { do: 'request', session: 'one', from: '/instructor', component: '/plant', action: 'set' }
const long = 'a'.repeat(65)

/** What is refused, in which section of the forms it is named, the check, the data, and words the refusal must say. */
const refused: readonly (readonly [what: string, read: Checked<unknown>, where: string, words: string])[] = [
  // the one rule
  ['an action of a component with a name of the session', checkDefinition({ ...pump, actions: { 'take out': { means: 'pull it' } } }),
    'actions.take out', 'every component offers'],
  ['a name that is not in the table, in a definition', checkDefinition({ ...pump, colour: 'blue' }), '.', 'the name "colour" is not known here'],
  // 1. a name
  ['a capital letter in a name', checkDefinitionName('pwr/Pump'), '.', 'not the name of a definition'],
  ['a dot in a part', checkDefinitionName('pwr/pump.a'), '.', 'not the name of a definition'],
  ['a comma, a colon and another sign in a part',
    checkDefinition({ ...pump, parameters: { 'a,b': { is: 1, means: 'm' }, 'a:b': { is: 1, means: 'm' }, 'a_b': { is: 1, means: 'm' } } }),
    'parameters', '"a_b" is not a name'],
  ['two spaces inside a part', checkDefinitionName('pwr/big  pump'), '.', 'not the name of a definition'],
  ['a space as the last sign of a part', checkDefinitionName('pwr/pump '), '.', 'not the name of a definition'],
  ['a part of 65 signs', checkDefinitionName(`pwr/${long}`), '.', 'not the name of a definition'],
  ['a definition\'s name of five parts', checkDefinitionName('a/b/c/d/e'), '.', '1 to 4 parts'],
  ['the number 0 of a definition', checkDefinitionName('pwr/pump#0'), '.', 'its number'],
  ['"//" in a name', checkComponentName('/plant//unit'), '.', 'not the name of a component'],
  ['"/" as the last sign', checkComponentName('/plant/unit/'), '.', 'not the name of a component'],
  ['".." after the first part of a full name', checkComponentName('/plant/../unit'), '.', 'not the name of a component'],
  ['"." after a part', checkComponentName('unit/./rcp-a'), '.', 'not the name of a component'],
  ['a file that people write under "session"', checkDefinition({ ...pump, name: 'session/one/before' }), 'name',
    'no file that people write begins with'],
  ['what a session wrote, under a name for all', checkDefinition({ ...pump, kept: true }), 'name', 'lies under "session" or "agent"'],
  ['an agent with no sort', checkAgent('one'), '.', 'not an agent'],
  ['an agent with a name of two parts', checkAgent('person a/b'), '.', 'not an agent'],
  // 2. a definition
  ['a later form', checkDefinition({ ...pump, form: 'definition/2' }), 'form', 'the form "definition/2" is not known'],
  ['a definition that does not say its form', checkDefinition({ name: 'pwr/pump', means: 'A pump.' }), '.', '"form" is needed'],
  ['a definition with no name', checkDefinition({ form: 'definition/1', means: 'A pump.' }), '.', '"name" is needed'],
  ['a definition that lacks a meaning', checkDefinition({ form: 'definition/1', name: 'pwr/pump' }), '.', '"means" is needed'],
  ['a name used twice in a definition',
    checkDefinition({ ...pump, variables: { start: { is: 0, means: 'm' } }, actions: { start: { means: 'start it' } } }), 'actions.start',
    'used twice'],
  ['a file with no checksum', checkVisuals({ '3d': { file: 'pump.glb' } }), '3d', 'with its checksum'],
  ['a visual that is not data by the sort of view', checkVisuals({ map: 'a circle' }), 'map', 'not data with names'],
  ['kept that is not true', checkDefinition({ ...pump, kept: false }), 'kept', 'is true, or left out'],
  // 3. one property, parameter or variable
  ['a parameter that lacks a meaning', checkDefinition({ ...pump, parameters: { capacity: { is: 40 } } }), 'parameters.capacity',
    '"means" is needed'],
  ['a sort that is none', checkSpec({ sort: 'integer', means: 'm' }), 'sort', 'is no sort'],
  ['a list of data with names as a sort', checkSpec({ sort: ['data'], means: 'm' }), 'sort', 'is no sort'],
  ['neither a sort nor what it is', checkSpec({ means: 'm' }), '.', 'no "sort", and no "is"'],
  ['limits that are not [least, most]', checkSpec({ is: 1, limits: [5, 0], means: 'm' }), 'limits', '[least, most]'],
  ['limits of a text', checkSpec({ is: 'summer', limits: [0, 1], means: 'm' }), 'limits', 'limits are for a number'],
  ['what it is, outside its limits', checkSpec({ is: 140, limits: [0, 100], unit: 'kg/s', means: 'm' }), 'is', 'at least 0 and at most 100 kg/s'],
  ['what it is, none of "one of"', checkSpec({ is: 'spring', 'one of': ['summer', 'winter'], means: 'm' }), 'is', 'is none of "summer", "winter"'],
  ['what it is, of another sort than it says', checkSpec({ is: 'forty', sort: 'number', means: 'm' }), 'is', 'is not a number'],
  ['a name in a spec that is not in the table', checkSpec({ is: 1, means: 'm', default: 2 }), '.', 'the name "default" is not known here'],
  ['data that does not fit: a number above its limits', checkData({ is: 40, limits: [0, 100], means: 'm' }, 900), '.', 'at most 100'],
  ['data that does not fit: a text for true or false', checkData({ is: true, means: 'm' }, 'yes'), '.', 'is not true or false'],
  ['data that does not fit: no name of a component', checkData({ sort: 'name', means: 'm' }, 'Unit A'), '.', 'not the name of a component'],
  ['data that does not fit: a number in a list of names', checkData({ sort: ['name'], is: [], means: 'm' }, ['plant/unit', 7]), '[1]',
    'not the name of a component'],
  ['data that does not fit: null', checkData({ is: 40, means: 'm' }, null), '.', 'null is not a number'],
  // 4. a use
  ['any other name in a use', checkUse({ of: 'pwr/pump', visuals: { map: {} } }), '.', 'the name "visuals" is not known here'],
  ['a use that changes the code of an engine', checkUse({ engine: { code: 'other' } }), 'engine', 'only the session writes'],
  ['a link with no "to"', checkUse({ link: { as: { shows: 'flow' } } }), 'link', '"to" is needed'],
  ['a name in a link that is not in the table', checkUse({ link: { to: 'unit/rcp-a', shows: 'flow' } }), 'link',
    'the name "shows" is not known here'],
  ['a use inside that says "session"', checkUse({ contains: { plant: { of: 'site/plant', session: { speed: 2 } } } }),
    'contains/plant.session', 'not of a scenario inside'],
  ['a parameter under a name that is no part', checkUse({ parameters: { 'Capacity': 60 } }), 'parameters', '"Capacity" is not a name'],
  ['connected that is no list', checkUse({ connected: 'unit/generator' }), 'connected', 'is not a list'],
  // 5. at
  ['at with pos and with lon', checkAt({ pos: [0, 0, 0], lon: 10.75, lat: 59.91 }), '.', 'not both and not neither'],
  ['at with neither', checkAt({ turn: 90 }), '.', 'not both and not neither'],
  ['pos of two numbers', checkAt({ pos: [2.58, 7.0] }), 'pos', 'pos is [x, y, z]'],
  ['lon with no lat', checkAt({ lon: 10.75 }), '.', '"lon" and "lat" together'],
  ['"from" in the at of a use', checkUse({ at: { pos: [0, 0, 0], from: '/plant' } }), 'at', 'the name "from" is not known here'],
  ['a tilt in at', checkAt({ pos: [0, 0, 0], tilt: 5 }), '.', 'the name "tilt" is not known here'],
  // 6. engine, role, session
  ['a place that may be requested and is not seen', checkRole({ sees: ['unit'], requests: ['yard'] }), 'requests', '"yard" is not seen'],
  ['a place that may be changed and is not seen', checkDefinition({ ...pump, role: { sees: [], changes: ['.'] } }), 'role.changes',
    '"." is not seen'],
  ['a role for someone who is none', checkRole({ for: ['everybody'] }), 'for[0]', 'not an agent'],
  ['"taken by" in a file that people write', checkRole({ 'taken by': ['person one'] }), '.', 'the name "taken by" is not known here'],
  ['"computed to" in a file that people write', checkDefinition({ ...pump, engine: { code: 'pwr', moves: [], 'computed to': 5 } }),
    'engine', 'the name "computed to" is not known here'],
  ['"started by" in a file that people write', checkSession({ 'started by': 'person one' }), '.', 'the name "started by" is not known here'],
  ['a time below 0', checkSession({ time: -1 }), 'time', '0 or more'],
  ['a time so far on that an engine cannot count on from it', checkSession({ time: 1e16 }), 'time', '1000000000 at most'],
  ['when left that is none of the three', checkSession({ 'when left': { it: 'sleeps', after: 30 } }), 'when left.it', '"rests", "runs on", "ends"'],
  ['keep writes that is none', checkSession({ 'keep writes': 'some' }), 'keep writes', '"all", "none"'],
  ['a date with no zone', checkSession({ date: '2027-01-12T07:00:00' }), 'date', 'with its zone'],
  ['a role\'s when left that is not "let go"', checkRole({ 'when left': { it: 'rests', after: 30 } }), 'when left.it', 'may be "let go"'],
  ['a role\'s when left that does not say after how long', checkRole({ 'when left': { it: 'let go' } }), 'when left', '"after" is needed'],
  ['a file whose name is a number', checkVisuals({ map: { file: 5, checksum: 'x', list: true } }), 'map.file', 'text'],
  ['a file of an engine with no checksum',
    checkDefinition({ ...pump, engine: { code: 'pwr', moves: [], files: [{ file: 'tables.bin' }] } }), 'engine.files[0]', '"checksum" is needed'],
  ['a use that names files of an engine', checkUse({ engine: { files: [] } }), 'engine', 'only the session writes'],
  ['"for" at the top of a definition that is not under "agent"', checkDefinition({ ...pump, for: 'all' }), 'for', 'under "agent" only'],
  ['"for" that is neither a list of names nor "all"', checkDefinition({ ...pump, name: 'agent/one/monday', kept: true, for: 'everybody' }),
    'for', 'may be "all"'],
  // 7. what the session writes
  ['"moved by" in a use that is sent', checkUse({ parameters: { capacity: 60 }, 'moved by': '/plant/unit' }), '.',
    'the name "moved by" is not known here'],
  ['"name" in a use that people write', checkUse({ name: '/plant/unit/rcp-a' }), '.', 'the name "name" is not known here'],
  ['"may be requested" in a file that people write',
    checkDefinition({ ...pump, contains: { a: { of: 'pwr/pump', 'may be requested': ['start'] } } }), 'contains/a',
    'the name "may be requested" is not known here'],
  ['a look that gives no name', checkSeen({ of: 'pwr/pump#3' }), '.', '"name" is needed'],
  ['a look with a name that is not full', checkSeen({ name: 'plant/unit' }), 'name', 'not a full name'],
  // 8. a line, and written
  ['a line with neither an action nor variables', checkLine(line), '.', 'not both and not neither'],
  ['a line with an action and variables', checkLine({ ...line, action: 'stop', answer: { done: true }, variables: { flow: 0 } }), '.',
    'not both and not neither'],
  ['a request written with no answer', checkLine({ ...line, action: 'stop' }), '.', 'written with its answer'],
  ['a line with no number', checkLine({ time: 0, component: '/plant', variables: { flow: 0 } }), '.', '"n" is needed'],
  ['"at" in a line, for the time', checkLine({ ...line, at: 3, variables: { flow: 0 } }), '.', 'the name "at" is not known here'],
  ['lines that are not in the order of n',
    checkWritten([{ ...line, n: 2, variables: { flow: 1 } }, { ...line, n: 2, variables: { flow: 2 } }]), '[1]', 'not in the order of n'],
  // 10. the four messages
  ['a message that is none of the four', checkMessage({ do: 'delete', session: 'one' }), '.',
    'a message is one of look at definitions, start, look, request'],
  ['a message with no "do"', checkMessage({ session: 'one' }), '.', 'a message is one of'],
  ['a message that says who sent it', checkMessage({ do: 'look', session: 'one', by: 'person one' }), '.', 'the name "by" is not known here'],
  ['a start that names the session', checkMessage({ do: 'start', scenario: 'site/region', session: 'monday' }), '.',
    'the name "session" is not known here'],
  ['a start with no scenario', checkMessage({ do: 'start' }), '.', '"scenario" is needed'],
  ['a look at definitions with a name that is none', checkMessage({ do: 'look at definitions', name: 'PWR' }), 'name',
    'not the name of a definition'],
  ['a look from a role with no session', checkMessage({ do: 'look', from: '/instructor' }), '.', 'say "session" too'],
  ['a look at a component with no role', checkMessage({ do: 'look', session: 'one', component: '/plant' }), '.', 'say "from" too'],
  ['a look that stays open and names no component', checkMessage({ do: 'look', session: 'one', from: '/instructor', open: true }), '.',
    'names one "component"'],
  ['a request that stays open and has no name', checkMessage({ ...request, action: 'drive', open: true }), '.', 'say "once"'],
  ['taking away what does not lie under an agent', checkMessage({ do: 'request', name: 'site/region', action: 'take out' }), 'name', '"agent/"'],
  ['"for" with a keep under the session', checkSent('keep', { as: 'session/one/before', means: 'm', for: 'all' }), 'for', 'goes with "agent/"'],
  ['a limit that is none', checkSession({ limits: { size: 5 } }), 'limits', 'the name "size" is not known'],
  ['a role for no agent at once', checkRole({ 'at most': 0 }), 'at most', '1'],
  ['requests in a role that sees nothing', checkDefinition({ ...pump, role: { requests: ['.'] } }), 'role.requests', 'says no "sees"'],
  ['a line of a later refusal that says who', checkLine({ ...line, action: 'stop', refuses: 1, by: 'person one', answer: { done: true } }),
    '.', 'stand in the line it refuses'],
  ['since that is no number of a line', checkMessage({ do: 'look', session: 'one', from: '/instructor', since: 'yesterday' }), 'since',
    'not a whole number'],
  ['"as" that is not text', checkMessage({ do: 'look', session: 'one', from: '/instructor', as: 'page' }), 'as', 'may be "text"'],
  ['a session\'s name of two parts', checkMessage({ do: 'look', session: 'a/b' }), 'session', 'not a name of one part'],
  ['a component that is not named in full', checkMessage({ ...request, component: 'plant', with: {} }), 'component', 'not a full name'],
  ['a request with no action', checkMessage({ do: 'request', session: 'one', component: '/plant' }), '.', '"action" is needed'],
  ['tried that is not true', checkMessage({ ...request, with: {}, tried: 'yes' }), 'tried', 'is true, or left out'],
  ['a request with no role, where one is needed',
    checkMessage({ do: 'request', session: 'one', component: '/plant/unit/rcp-a', action: 'stop' }), '.', 'requested from a role'],
  // 11. answers
  ['an answer with no "done"', checkAnswer({ told: 'Now: capacity 60.' }), '.', '"done" is needed'],
  ['a refusal that does not say why', checkAnswer({ done: false, instead: 'Send less.', because: 'limit' }), '.',
    'a refusal says "why", "instead" and "because"'],
  ['because that is none of the seven', checkAnswer({ done: false, why: 'w', instead: 'i', because: 'size' }), 'because',
    'may be "message", "name", "role", "data", "engine", "limit", "server"'],
  ['a fault that names no component', checkAnswer({ done: true, faults: [{ at: '/plant', why: 'w' }] }), 'faults[0]',
    'the name "at" is not known here'],
  ['what is now so, with a name only a look has', checkAnswer({ done: true, now: { name: '/plant' } }), 'now', 'the name "name" is not known here'],
  ['an answer with a name that is not in the table', checkAnswer({ done: true, result: 1 }), '.', 'the name "result" is not known here'],
  // 12. the actions every component offers
  ['set with nothing', checkMessage(request), 'with', 'not data with names'],
  ['set with a name the session alone writes', checkMessage({ ...request, with: { role: { 'taken by': ['person two'] } } }), 'with.role',
    'the name "taken by" is not known here'],
  ['keep with no name to keep under', checkSent('keep', { means: 'Before the test.' }), '.', '"as" is needed'],
  ['keep with no meaning', checkSent('keep', { as: 'agent/one/monday' }), '.', '"means" is needed'],
  ['keep under a name for all', checkSent('keep', { as: 'site/region', means: 'The region.' }), 'as', 'under "session/"'],
  ['keep under a name with a number', checkSent('keep', { as: 'agent/one/monday#2', means: 'Monday.' }), 'as', 'with no number'],
  ['keep with written that is none', checkSent('keep', { as: 'agent/one/monday', means: 'Monday.', written: 'some' }), 'written', '"all", "none"'],
  ['keep begun from number 0', checkSent('keep', { as: 'agent/one/monday', means: 'Monday.', 'begun from': 0 }), 'begun from', 'count up from 1'],
  ['an action that takes a change back and is none that changes', checkMessage({ ...request, action: 'stop', with: {}, reverses: 4 }), 'reverses', 'taken back with'],
  ['take in with neither a definition nor a component', checkSent('take in', { name: 'amb-1' }), '.', 'not both and not neither'],
  ['take in with both', checkSent('take in', { name: 'amb-1', of: 'road/ambulance', component: '/amb-1' }), '.', 'not both and not neither'],
  ['take in with no name', checkSent('take in', { of: 'road/ambulance' }), '.', '"name" is needed'],
  ['take out that is sent something', checkSent('take out', { name: 'amb-1' }), '.', '"take out" is sent nothing'],
  ['end that is sent something', checkMessage({ do: 'request', session: 'one', component: '/', action: 'end', with: { written: 'all' } }),
    'with', '"end" is sent nothing'],
  ['leave with who that is no agent', checkSent('leave', { who: 'two' }), 'who', 'not an agent'],
  // 13. visuals
  ['shows that names more than one part', checkVisuals({ text: { shows: { flow: 'unit/flow' } } }), 'text.shows.flow', 'not a name of one part'],
  ['a real time that is not in UTC', checkWritten([{ n: 1, time: 0, component: '/amb', variables: { along: 1 }, 'written at': '2026-12-31T10:12:05+01:00' }]), '[0].written at', 'not a real time in UTC'],
  ['a sort of view that is no part', checkVisuals({ '3D': { symbol: 'circle' } }), '.', '"3D" is not a name'],
]

test.each(refused.map(([what, read, where, words]) => [what, read, where, words] as const))('refused: %s', (_what, read, where, words) => {
  const said = (read.faults ?? []).map(fault => `${fault.in}: ${fault.why}`)
  expect(read.data).toBeUndefined()
  expect(said.filter(fault => fault.startsWith(`${where}: `) && fault.includes(words))).toHaveLength(1)
})

test('every fault of one text is told at once', () => {
  const read = checkDefinition({ form: 'definition/1', name: 'Pwr/Pump', parameters: { capacity: { is: 900, limits: [0, 100] } },
    engine: { stands: {} }, wrong: 1 })
  expect(read.faults?.map(fault => fault.in)).toEqual(['.', 'name', '.', 'parameters.capacity', 'engine'])
})

test('".." above "/" is refused where the name is read', () => {
  expect(fullName('/plant', '../../unit')).toBeUndefined()
  expect(fullName('/plant', '../unit')).toBe('/unit')
})
