// The loudspeaker of this page. A browser lets a page sound only once somebody has pressed something on it: until then it is held back,
// and the page says so. In a browser that a test drives nothing sounds.
import type { Priority } from '../at-a-glance.ts'
import { TONES, chordOf, samplesOf } from './alarm-sound.ts'
import type { Sound } from './heard.ts'

export type Loudspeaker = {
  /** The tone that is heard from now on, round after round; undefined: none. The same again changes nothing. */
  plays(tone: Priority | undefined): void
  /** Once, beside the tone that is heard. One that the browser holds back is not made up for later. */
  once(sound: Pick<Sound, 'hertz' | 'lasts'>): void
  /** Asks the browser again. It listens to that only while something is pressed. */
  pressed(): void
  end(): void
}
/** Seconds in which a tone is let go. */
const FADES = 0.03
/** What comes later than so many ms is no longer what was heard. */
const LATE = 1500
const NONE: Loudspeaker = { plays: () => undefined, once: () => undefined, pressed: () => undefined, end: () => undefined }

/** `held`: told whether the browser holds the sound back, each time that is otherwise. */
export const loudspeaker = (held: (is: boolean) => void): Loudspeaker => {
  if (navigator.webdriver || typeof AudioContext === 'undefined') return NONE
  let context: AudioContext | undefined, now: { readonly tone: Priority; stop(): void } | undefined
  const say = (): void => held(context !== undefined && context.state !== 'running')
  /** Made with the first tone: a page with nothing to say asks for no sound. */
  const opened = (): AudioContext => {
    if (context === undefined) { context = new AudioContext(); context.addEventListener('statechange', say); void context.resume().catch(() => undefined) }
    say()
    return context
  }
  const begin = (tone: Priority): { readonly tone: Priority; stop(): void } => {
    const its = opened(), samples = samplesOf(TONES[tone], its.sampleRate), buffer = its.createBuffer(1, samples.length, its.sampleRate), source = its.createBufferSource(), level = its.createGain()
    buffer.copyToChannel(samples, 0)
    source.buffer = buffer, source.loop = true
    source.connect(level).connect(its.destination)
    source.start()
    return { tone, stop: () => { level.gain.setTargetAtTime(0, its.currentTime, FADES / 3); source.stop(its.currentTime + 2 * FADES) } }
  }
  return {
    plays: tone => { if (tone === now?.tone) return; now?.stop(); now = tone === undefined ? undefined : begin(tone) },
    once: ({ hertz, lasts }) => {
      const its = opened(), asked = Date.now()
      void its.resume().then(() => {
        if (its !== context || Date.now() - asked > LATE) return
        const samples = chordOf(hertz, lasts, its.sampleRate), buffer = its.createBuffer(1, samples.length, its.sampleRate), source = its.createBufferSource()
        buffer.copyToChannel(samples, 0)
        source.buffer = buffer, source.connect(its.destination), source.start()
      }).catch(() => undefined)
    },
    pressed: () => { if (context !== undefined && context.state !== 'running') void context.resume().catch(() => undefined) },
    end: () => { now?.stop(); now = undefined; context?.removeEventListener('statechange', say); void context?.close(); context = undefined },
  }
}
