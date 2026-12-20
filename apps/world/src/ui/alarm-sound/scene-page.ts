// A scene page's alarm sound in the browser: the sound (alarm-sound.ts) and its feed (scene-alarm-sound.ts) over the
// browser's own parts: a BroadcastChannel and a lock shared by every page of this browser that shows the scene, the
// mute kept in localStorage like the theme, the Web Audio output, and one read a second of the annunciated sample
// shared by those pages while its word on anything that may sound is still open.

import type { AlertRow } from '../../features/displays/alerts/rows.ts'
import type { WireSample } from '../../features/displays/compose/wire.ts'
import { browserSharedSceneSocketPorts, browserSharesSceneSockets } from '../app/shared-scene-socket.ts'
import { createSharedPoll } from '../app/shared-scene-poll.ts'
import { currentActiveRoleSet, withActiveRoleSet } from '../roles/role-session.ts'
import { workspaceApiPath } from '../workspace-context.ts'
import { createAlarmSound, type AlarmMuteStore, type AlarmSoundPorts, type AlarmSoundView } from './alarm-sound.ts'
import { annunciatedFacts, annunciatedSampleState, createSceneAlarmSound } from './scene-alarm-sound.ts'
import { createWebAudio } from './web-audio.ts'

/** The browser's mute for every page and scene: set while the person keeps alarm sounds quiet. */
export const ALARM_MUTE_STORAGE_KEY = 'leitbild.alarm-sound.muted'
const SAMPLE_EVERY_MS = 1_000

export interface PageAlarmSound {
  /** The alert rows of the plugins that annunciate audibly, and whether the scene has any object of such a plugin at all. */
  readonly update: (rows: ReadonlyArray<AlertRow>, annunciates: boolean) => void
  readonly rest: (resting: boolean) => void
  readonly press: () => void
  readonly stop: () => void
}

/** The mute over localStorage; a page whose storage is denied keeps its own, for as long as it is open. */
const browserMute = (): AlarmMuteStore => {
  let own = false
  const read = (): boolean => {
    try { return localStorage.getItem(ALARM_MUTE_STORAGE_KEY) === 'muted' } catch { return own }
  }
  return {
    muted: read,
    set: muted => {
      own = muted
      try { if (muted) localStorage.setItem(ALARM_MUTE_STORAGE_KEY, 'muted'); else localStorage.removeItem(ALARM_MUTE_STORAGE_KEY) } catch { /* A denied storage keeps the page's own mute. */ }
    },
    watch: changed => {
      const listener = (event: StorageEvent): void => { if (event.key === ALARM_MUTE_STORAGE_KEY || event.key === null) changed() }
      window.addEventListener('storage', listener)
      return () => window.removeEventListener('storage', listener)
    },
  }
}

/** A page alone, where the browser has no lock manager or BroadcastChannel: it is its own holder. */
const ownPorts = (): Pick<AlarmSoundPorts, 'channel' | 'lock'> => ({
  channel: () => ({ postMessage: () => {}, onmessage: null, close: () => {} }),
  lock: async (_name, signal, granted) => {
    if (signal.aborted) return
    await granted()
  },
})

const readSample = async (sceneId: string): Promise<WireSample> => {
  const path = withActiveRoleSet(workspaceApiPath(`/scenes/${encodeURIComponent(sceneId)}/displays/sample`))
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ state: annunciatedSampleState(new Date().toISOString()) }) })
  if (!response.ok) throw new Error(`Reading the scene's annunciated alarms failed with HTTP ${response.status}`)
  return (await response.json() as { readonly sample: WireSample }).sample
}

export const startPageAlarmSound = (config: { readonly workspaceId: string; readonly sceneId: string; readonly onView: (view: AlarmSoundView) => void }): PageAlarmSound => {
  const shares = browserSharesSceneSockets()
  const shared = shares ? browserSharedSceneSocketPorts() : ownPorts()
  const name = `${config.workspaceId}:${config.sceneId}`
  const sound = createAlarmSound({
    name,
    onView: config.onView,
    ports: {
      channel: shared.channel,
      lock: shared.lock,
      mute: browserMute(),
      audio: createWebAudio,
      now: () => Date.now(),
      every: (callback, ms) => { const id = window.setInterval(callback, ms); return () => window.clearInterval(id) },
    },
  })
  const feed = createSceneAlarmSound({
    sound,
    poll: ({ wanted, apply }) => {
      const read = async () => annunciatedFacts(await readSample(config.sceneId))
      if (shares) return createSharedPoll({ name: `${name}:alarm-sound:${currentActiveRoleSet()?.join(',') ?? ''}`, everyMs: SAMPLE_EVERY_MS, read, apply, wanted, ports: browserSharedSceneSocketPorts() })
      let asking = false
      const id = window.setInterval(() => {
        if (asking || !wanted()) return
        asking = true
        void read().then(apply, () => { /* the next period asks again; an alarm the read never answers for sounds after its wait */ }).finally(() => { asking = false })
      }, SAMPLE_EVERY_MS)
      return { stop: () => window.clearInterval(id) }
    },
    now: () => Date.now(),
    later: (callback, ms) => { const id = window.setTimeout(callback, ms); return () => window.clearTimeout(id) },
  })
  // Any press or key on the page of a scene that annunciates lets a browser that waits for one (Safari, a framed screen)
  // start the page's sound; a scene whose plugins sound nothing makes none.
  let annunciates = false
  const gesture = (): void => { if (annunciates) sound.gesture() }
  window.addEventListener('pointerdown', gesture, { capture: true })
  window.addEventListener('keydown', gesture, { capture: true })
  return {
    update: (rows, any) => { annunciates = any; feed.update(rows) },
    rest: feed.rest,
    press: sound.press,
    stop: () => {
      window.removeEventListener('pointerdown', gesture, { capture: true })
      window.removeEventListener('keydown', gesture, { capture: true })
      feed.stop()
    },
  }
}
