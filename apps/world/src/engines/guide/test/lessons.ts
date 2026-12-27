// The lessons of the guided prepared scenarios of today, each step a component. Today's ways to end a step are three ways here:
// an acknowledgement and a display that was opened are `go on`; a time, a variable or a status is what the step waits for; an
// answer of an AI is a request it waits for, made from the AI's role. A name is read from the guide the step is in.

export type Said = { readonly [name: string]: unknown }
const step = (label: string, say: string, more: Said = {}): Said => ({ of: 'tools/guide/step', parameters: { label, say, ...more } })
const shows = (...names: string[]): Said => ({ show: names.map(name => `../${name}`) })
/** Words for the AI, and the step is over when it has said something from its role. */
const offers = (words: string): Said => ({ offers: words, 'request of': '../talk', request: 'say', 'request from': '../assistant' })
const lesson = (name: string, means: string, steps: { readonly [name: string]: Said }, of = 'tools/guide'): Said => ({
  form: 'definition/1', name: `lesson/${name}`, of, means,
  contains: Object.fromEntries(Object.entries(steps).map(([step, said], i) => [step, { ...said, parameters: { number: i + 1, ...(said.parameters as Said) } }])),
})
const further = step('Continue exploring', 'The guide is finished, and the session goes on. Keep it before you try something else.')

export const lessons: readonly Said[] = [
  lesson('engineering grid', 'Compare power with the energy of an interval.', {
    compare: step('Keep power and energy distinct', 'Say how long an interval is before you compute its energy.'),
    explore: step('Inspect the alternatives', 'Compare the results, and look at what was assumed for each.'),
  }),
  lesson('engineering thermal', 'Inspect a thermal comparison that rests on conditions.', {
    compare: step('Compare two ways', 'Compare how the plant runs now with one change to it.'),
    explore: step('Inspect the evidence', 'Look at the time, at what was assumed, and at what the plant does not compute.'),
  }),
  lesson('fire desk', 'One card on how the desk works.', {
    explore: step('Six calls in under an hour', 'Open a call to question the caller, to say what it is and to send units.'),
  }),
  // Four roles are led side by side, each with a step of its own: four guides of one definition, and nobody sees another's step.
  lesson('border', 'Operate from one picture of the border.', {
    ready: step('Agree before the time runs', 'Look at your own picture, and tell the instructor when you are ready.', { number: 1 }),
    perspective: step('Keep to your picture', 'Speak at the end only of what you were let see.', { number: 3 }),
    explore: step('Continue exploring', 'The guide is finished, and the session goes on.', { number: 4 }),
  }),
  lesson('border/instructor', 'For the instructor at the border.', { control: step('Instructor check', 'Look at both pictures, then let the time run.', { number: 2, ...shows('dispatch') }) }, 'lesson/border'),
  lesson('border/dispatcher', 'For the dispatcher at the border.', { civil: step('Dispatch in your picture', 'Send a unit to a call, and look at when it arrives.', { number: 2, ...shows('dispatch') }) }, 'lesson/border'),
  lesson('border/observer', 'For whoever observes at the border.', { observe: step('Observe before you name it', 'Look at your tracks and how old they are, then order.', { number: 2, ...shows('observer') }) }, 'lesson/border'),
  lesson('border/armour', 'For whoever leads the armour at the border.', { armour: step('Lead from your own picture', 'Give an order, hear it said back, and look at where the unit is.', { number: 2, ...shows('armour') }) }, 'lesson/border'),
  lesson('recirculation', 'Establish cooled recirculation.', {
    orient: step('Find unit 2', 'Open its display before the leak begins.', shows('unit-2')),
    'release time': step('Let the time run to the leak', 'The leak begins ten seconds after the start.', { time: 10 }),
    procedure: step('Turn to the AI', 'Send these words, or others of your own.', offers('Run the procedure for unit 2, and name the duties that go on.')),
    verify: step('Inspect what was reached', 'Look at the source, at the cooling path and at the injection.', shows('unit-2')),
    comparison: step('Keep a comparison apart', 'Keep the session and start it again before you try a wrong order.'),
    handoff: step('Choose a duty that goes on', 'Say who watches it from now on.'),
    explore: further,
  }),
  lesson('emergency', 'Judge the exercise.', { explore: step('Judge the 30 minutes', 'Compare when units arrived with the objectives.') }),
  lesson('normal operation', 'A calm look around.', {
    unit: step('Find a unit', 'Find unit 1 on the map.', shows('unit-1')),
    display: step('Open its display', 'Look at one variable, its unit and the time.', shows('unit-1')),
    weather: step('Look at something else that runs', 'The rain is computed, and does nothing to the plant here.', shows('weather')),
    grid: step('Look at the shared grid', 'Look at generation, load and alarms.', shows('grid')),
    analyst: step('Turn to the AI', 'Send these words, or others of your own.', offers('Compare unit 1 and unit 2, and offer to show where they differ.')),
    'safe copy': step('Try a change apart', 'Keep the session first, and start what you kept.'),
    explore: further,
  }),
  lesson('offsite power', 'Restore a connection to the grid.', {
    orient: step('Find unit 1', 'Find it on the map.', shows('unit-1')),
    display: step('Open its display', 'Look at the time and at one variable.', shows('unit-1')),
    report: step('Turn to the AI', 'Send these words, or others of your own.', offers('How is unit 1?')),
    grid: step('Find the connection to the grid', 'Look at the breakers and at the alarms.', shows('grid')),
    'fault time': step('Let the time run to the fault', 'The fault comes two minutes after the start.', { time: 120 }),
    'observe loss': step('Check what was lost', 'It is over when unit 1 has no power from the grid.', { ...shows('unit-1'), until: '../unit-1.powered', 'is true': false }),
    restore: step('Restore one path', 'Close one breaker. It is over when unit 1 has power from the grid again.', { ...shows('grid'), until: '../unit-1.powered', 'is true': true }),
    compare: step('Power is back, and the turbine is not', 'Look at the alarms that are left.'),
    explore: further,
  }),
  lesson('quarry', 'Three people, one quarry.', {
    drivers: step('Get two drivers', 'One takes the loader, and one takes the truck.', shows('machines')),
    explore: step('Guide them to the tipping place', 'The tipping place is north of the heap.'),
  }),
  lesson('ferry', 'Watch a ferry cross by itself.', {
    start: step('Let the time run', 'The ferry leaves after two minutes.'),
    'open water': step('On open water', 'It begins each turn early, because it is long.'),
    orders: step('Give it orders', 'Take the bridge to steer it; leave it, and it sails on by itself.'),
    berth: step('Into the berth', 'Its thrusters bring it in and stop it clear of the fenders.'),
    explore: step('And back', 'It is the same at both ends, and never turns round.'),
  }),
  lesson('frequency', 'Follow the frequency when a generator trips.', {
    baseline: step('Look at how it is before', 'Look at the frequency and at the reserves.', shows('grid')),
    'trip time': step('Let the time run to the trip', 'The generator trips two minutes after the start.', { time: 120 }),
    nadir: step('Follow the fall', 'Look at the log for the lowest frequency.'),
    restoration: step('Observe the recovery', 'It is over when the frequency is 49.9 or more.', { until: '../grid.frequency', 'at least': 49.9 }),
    explain: step('Explain it', 'Say when each reserve answered, and what is left.'),
    explore: further,
  }),
  lesson('corridor', 'Compare two futures of a corridor.', {
    weakness: step('Look at the corridor', 'A line trips ten minutes after the start.', shows('grid')),
    copy: step('Make a second session', 'Keep this one, and start what you kept.'),
    remedy: step('Turn to the AI', 'Send these words, or others of your own.', offers('Which change makes the corridor safe? Say why before you change anything.')),
    apply: step('Do only what you looked through', 'Do it in the second session, and leave this one as it is.'),
    'line time': step('Let the time run to ten minutes', 'Let the second session run as far.', { time: 600 }),
    'two futures': step('Compare what happened', 'Compare load, frequency and lines in both.'),
    explore: further,
  }),
  lesson('monitor', 'Look at live evidence with care.', {
    sources: step('Find the sources', 'A source that gives nothing is missing evidence.', shows('monitor')),
    times: step('Look at the times', 'When was it observed, and how long does it hold?'),
    summary: step('Turn to the AI', 'Send these words, or others of your own.', offers('Sum up what is observed now, and say what is missing.')),
    gaps: step('Find a gap', 'Say what cannot be known because of it.'),
    'live time': step('Go on in live time', 'This session follows the day outside.'),
    explore: further,
  }),
  lesson('maintenance', 'Plan a week of maintenance.', {
    compare: step('Is it done by Wednesday evening?', 'Compare the schedules, or turn to the AI.', { ...shows('plant'), offers: 'Can the work be done by 20:00 on Wednesday? And by 19:00?' }),
    explore: step('Try another deadline', 'Open a task to see its crews and why it starts when it does.'),
  }),
  lesson('ports', 'Lead and drive.', {
    units: step('Send units', 'Open a call, and send the units it suggests.', shows('dispatch')),
    train: step('Stop the train', 'Take the role of the train dispatcher, and let the train wait.', shows('railway')),
    explore: step('Drive a unit yourself', 'Take the cab of an ambulance; leave it, and it drives on by itself.'),
  }),
  lesson('supply', 'Dispatch the first delivery.', {
    depots: step('Find the depots and the requests', 'Compare how urgent they are.', shows('dispatch')),
    dispatch: step('Send the first truck', 'Send truck 3 to the field kitchen.', shows('kitchen')),
    arrival: step('Observe that it arrives', 'It is over when truck 3 is at its task.', { ...shows('truck-3'), until: '../truck-3.status', 'is text': 'at its task' }),
    queue: step('Line up the next', 'Look at what a truck can carry before you send it.'),
    outcomes: step('Look at how it went', 'Look at the longest wait.'),
    explore: further,
  }),
  lesson('trains', 'Meet on a single track.', {
    dispatcher: step('Open the diagram of the dispatcher', 'A route is set from one signal to the next.', shows('railway')),
    driver: step('Open the desk of the driver', 'Nothing moves until a signal clears.'),
    choose: step('Choose where they meet', 'Let one train wait, or send it on.'),
    explore: step('Look back', 'Let the AI tell who set which route, and when.'),
  }),
]
