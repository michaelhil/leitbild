export type StartupStepId =
  | 'route'
  | 'interface'
  | 'scene'
  | 'snapshot'
  | 'map'
  | 'objects'
  | 'realtime'
  | 'ready'

export type StartupStepStatus = 'pending' | 'running' | 'done' | 'failed'

export interface StartupStepDetail {
  readonly label: string
  readonly value: string
}

export interface StartupStep {
  readonly id: StartupStepId
  readonly label: string
  readonly status: StartupStepStatus
  readonly startedAtMs?: number
  readonly completedAtMs?: number
  readonly error?: string
  readonly details?: ReadonlyArray<StartupStepDetail>
}

export const createStartupSteps = (nowMs = performance.now()): ReadonlyArray<StartupStep> => [
  { id: 'route', label: 'Read route', status: 'pending' },
  { id: 'interface', label: 'Prepare interface', status: 'pending' },
  { id: 'scene', label: 'Open scene', status: 'pending' },
  { id: 'snapshot', label: 'Load snapshot', status: 'pending' },
  { id: 'map', label: 'Start map', status: 'pending', startedAtMs: nowMs },
  { id: 'objects', label: 'Render operational objects', status: 'pending' },
  { id: 'realtime', label: 'Connect realtime updates', status: 'pending' },
  { id: 'ready', label: 'Ready', status: 'pending' },
]

const updateStep = (
  steps: ReadonlyArray<StartupStep>,
  id: StartupStepId,
  update: (step: StartupStep) => StartupStep,
): ReadonlyArray<StartupStep> => {
  let changed = false
  const next = steps.map(step => {
    if (step.id !== id) return step
    const updated = update(step)
    if (updated !== step) changed = true
    return updated
  })
  return changed ? next : steps
}

export const startStartupStep = (
  steps: ReadonlyArray<StartupStep>,
  id: StartupStepId,
  nowMs = performance.now(),
): ReadonlyArray<StartupStep> =>
  updateStep(steps, id, step => {
    const { error: _error, ...stepWithoutError } = step
    return {
      ...stepWithoutError,
      status: step.status === 'done' ? 'done' : 'running',
      startedAtMs: step.startedAtMs ?? nowMs,
    }
  })

export const completeStartupStep = (
  steps: ReadonlyArray<StartupStep>,
  id: StartupStepId,
  nowMs = performance.now(),
): ReadonlyArray<StartupStep> =>
  updateStep(steps, id, step => {
    if (step.status === 'done') return step
    const { error: _error, ...stepWithoutError } = step
    return {
      ...stepWithoutError,
      status: 'done',
      startedAtMs: step.startedAtMs ?? nowMs,
      completedAtMs: nowMs,
    }
  })

export const failStartupStep = (
  steps: ReadonlyArray<StartupStep>,
  id: StartupStepId,
  error: string,
  nowMs = performance.now(),
): ReadonlyArray<StartupStep> =>
  updateStep(steps, id, step => ({
    ...step,
    status: 'failed',
    startedAtMs: step.startedAtMs ?? nowMs,
    completedAtMs: nowMs,
  error,
}))

export const setStartupStepDetails = (
  steps: ReadonlyArray<StartupStep>,
  id: StartupStepId,
  details: ReadonlyArray<StartupStepDetail>,
): ReadonlyArray<StartupStep> =>
  updateStep(steps, id, step => {
    const existing = step.details ?? []
    const unchanged = existing.length === details.length
      && existing.every((detail, index) => (
        detail.label === details[index]?.label
        && detail.value === details[index]?.value
      ))
    return unchanged ? step : { ...step, details }
  })

export const resetStartupStepsAfter = (
  steps: ReadonlyArray<StartupStep>,
  firstResetStepId: StartupStepId,
): ReadonlyArray<StartupStep> => {
  const firstResetIndex = steps.findIndex(step => step.id === firstResetStepId)
  if (firstResetIndex < 0) throw new Error(`unknown startup step: ${firstResetStepId}`)
  return steps.map((step, index) => (
    index < firstResetIndex
      ? step
      : {
          id: step.id,
          label: step.label,
          status: 'pending',
        }
  ))
}

/**
 * The steps startup waits for and fails with. A page that shows a screen's
 * surface needs nothing from the base map, so its map step is left out: the
 * map still starts and reports under the surface, but neither holds readiness
 * back nor fails it. Every other step counts on every page.
 */
export const startupStepsAwaited = (
  steps: ReadonlyArray<StartupStep>,
  config: { readonly map: boolean },
): ReadonlyArray<StartupStep> =>
  config.map ? steps : steps.filter(step => step.id !== 'map')

export const startupIsReady = (steps: ReadonlyArray<StartupStep>): boolean =>
  steps.find(step => step.id === 'ready')?.status === 'done'
  && !startupHasFailed(steps)

export const startupHasFailed = (steps: ReadonlyArray<StartupStep>): boolean =>
  steps.some(step => step.status === 'failed')

/**
 * What the startup checklist says at its head. A session that is there and lacks only its map says just that: the
 * simulation goes on, and the page works without a map. What the map itself reported stays under the step's details.
 */
export const startupNoticeFor = (steps: ReadonlyArray<StartupStep>): { readonly title: string; readonly text: string } => {
  const failed = steps.filter(step => step.status === 'failed')
  if (failed.length === 1 && failed[0]!.id === 'map' && steps.find(step => step.id === 'snapshot')?.status === 'done') {
    return { title: 'Only the map is missing', text: 'The simulation is running. The map behind it did not load, or not all of it. Retry loads it again; or close this message and go on without the map.' }
  }
  if (failed.length > 0) return { title: 'Simulation startup issue', text: failed[0]!.error ?? `${failed[0]!.label} failed` }
  if (startupIsReady(steps)) return { title: 'Simulation ready', text: 'The control surface is ready.' }
  return { title: 'Opening simulation', text: steps.find(step => step.status === 'running')?.label ?? 'Preparing the control surface.' }
}

/** The startup checklist shows while steps run or after one failed; once every step succeeded there is nothing to read. */
export const startupModalShouldShow = (config: {
  readonly routeMode: 'picker' | 'scene'
  readonly dismissed: boolean
  readonly steps: ReadonlyArray<StartupStep>
}): boolean =>
  config.routeMode === 'scene'
  && !config.dismissed
  && !startupIsReady(config.steps)
