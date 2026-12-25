import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
import { dispatchWords } from './dispatch-words.ts'

/** A ride over the whole screen, its header with it, and back. */
export interface LargePicture {
  readonly large: boolean
  /** Why this screen would not do it. */
  readonly refused: string | null
  readonly toggle: () => Promise<void>
  /** Back to its place, where it is large, because the ride is over; an old refusal goes with it. */
  readonly leave: () => Promise<void>
}

/** `place`: what fills the screen; `after`: what follows either way, such as the keyboard going back to the picture. */
export const createLargePicture = (place: () => HTMLElement | null, after: () => void): LargePicture => {
  let large = $state(false)
  let refused = $state<string | null>(null)
  runOnMount(() => {
    const sized = (): void => { large = document.fullscreenElement !== null && document.fullscreenElement === place() }
    document.addEventListener('fullscreenchange', sized)
    return () => { document.removeEventListener('fullscreenchange', sized) }
  })
  return {
    get large() { return large },
    get refused() { return refused },
    toggle: async () => {
      refused = null
      try {
        if (large) await document.exitFullscreen()
        else await place()?.requestFullscreen()
      } catch (error) {
        refused = `${dispatchWords.largeRefused}: ${error instanceof Error ? error.message : String(error)}`
      }
      after()
    },
    leave: async () => {
      refused = null
      if (large) await document.exitFullscreen()
    },
  }
}
