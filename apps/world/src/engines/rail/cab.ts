// What the devices in the cab of a train say to its driver, in one sentence. It is worked out from the railway's own view of a driver, which
// leaves out what a driver could not see or know. No key of a view stands in it: which key does what is a view's to say.
import type { DriverView } from './laws/run/views.ts'
import { arrivedAt } from './diagram/hand.ts'

/**
 * What they say now: what the train stop or the vigilance device does and what ends it, or why the train stands. Null: they say
 * nothing. What is most pressing is said, and nothing beside it.
 */
export const devicesSay = (is: DriverView): string | null => {
  const { stop, awake, lamps, turn } = is, stands = is.speedKmh === 0, power = is.notch > 0 || (is.pushed ?? 0) > 0, go = is.notch > 0 ? 'Take the handle out of power.' : power ? 'Let go of the lever for power.' : 'Let the brake go.'
  if (is.stuck !== null) return `The train cannot go on: it has run into ${is.stuck}.`
  if (awake === 'brakes') return stands ? `Nobody touched the controls. ${go}` : 'Nobody touched the controls: the train brakes.'
  if (stop.state === 'brakes')
    return stop.past ? (stands ? `Passed a signal at stop. Call the dispatcher. ${go}` : 'Passed a signal at stop: the train brakes. Call the dispatcher.')
      : stands ? `The train was too fast for the signal. ${go}` : 'Too fast for the signal ahead: the train brakes.'
  if (awake === 'warns') return 'Press awake, or the train brakes.'
  if (stop.state === 'slows') return 'Faster than allowed: the train slows.'
  if (stop.state === 'warns') return 'Brake now for the signal ahead.'
  if (!stands) return null
  if (turn !== null && turn.leftS !== null) return 'You walk to the other end of the train.'
  if (arrivedAt(is)) return 'The trip is over: you have arrived.'
  if (turn !== null) return 'The train goes on the other way from here: change ends.'
  if (lamps.main === null) return null
  if (lamps.main.aspect === 'stop') return 'The signal is at stop: wait here.'
  return power ? null : 'The signal is clear.'
}
