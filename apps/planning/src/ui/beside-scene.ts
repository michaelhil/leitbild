// The Library beside a scene: the plans linked to it, the Definitions this scene allows, what Planning can read
// in it, and starting a plan for it with the operations the plan screen uses to link a scene.
import { ABOUT_RELATION, type ModuleDefinitionDescriptor, type ModuleResourceDescriptor } from '@leitbild/contracts'
import type { Edit } from '@leitbild/schedule/plan/edit-schema.ts'
import { PLAN, refusalText, SCENE, type PlanningClient } from './api.ts'
import { goalsEdit, planEdits, type PlanForm } from './edit-forms.ts'
import { summaryDataSchema } from '@leitbild/schedule/api/contract.ts'
import type { Progress } from './plan-actions.ts'

/** The scene a plan is about, from the `about` link Planning publishes on a linked plan; null for an unlinked plan. */
export const linkedSceneOf = (plan: ModuleResourceDescriptor): string | null =>
  plan.links.find(link => link.rel === ABOUT_RELATION && link.ref.moduleId === 'world' && link.ref.type === SCENE)?.ref.id ?? null

/** The plans for this scene, then the plans linked to no scene. Plans linked to another scene belong with it. */
export const plansBesideScene = (resources: readonly ModuleResourceDescriptor[], scene: string) => {
  const plans = resources.filter(resource => resource.ref.type === PLAN)
  return { forScene: plans.filter(plan => linkedSceneOf(plan) === scene), unlinked: plans.filter(plan => linkedSceneOf(plan) === null) }
}

/** This scene as the Host's catalogue lists it, or null when it is not listed. */
export const sceneResourceOf = (resources: readonly ModuleResourceDescriptor[], scene: string): ModuleResourceDescriptor | null =>
  resources.find(resource => resource.ref.type === SCENE && resource.ref.id === scene) ?? null

/** The blank plan: a Definition that names no scene. */
export const blankDefinitionId = 'blank'

/**
 * The Definitions this scene allows: the blank plan, and those of the scene's prepared scene. A plan Definition that names
 * a scene has that scene's id as its own id (beside-run.test.ts holds every bundled Definition to it), so
 * it is matched against the scene the scene was started from, as SceneChoice `matches` does for a plan.
 */
export const definitionsForScene = (definitions: readonly ModuleDefinitionDescriptor[], scene: ModuleResourceDescriptor): readonly ModuleDefinitionDescriptor[] =>
  definitions.filter(definition => definition.ref.id === blankDefinitionId || (scene.sourceDefinition !== undefined && definition.ref.id === scene.sourceDefinition.id))

/** Planning publishes a primary action only for a Definition planning.plan.create starts on its own; a guided one opens per scene. */
export const startsHere = (definition: ModuleDefinitionDescriptor): boolean => definition.primaryCapabilityId !== undefined

/** What Planning can read in this scene, from World's planning index: items by kind, or why it cannot read it. */
export type SceneOffer =
  | { readonly state: 'reading' }
  /** `simulationAt`: the latest simulation time a read value describes, or null when the scene gave none. */
  | { readonly state: 'read'; readonly kinds: ReadonlyArray<{ readonly kind: string; readonly count: number }>; readonly simulationAt: string | null }
  | { readonly state: 'not-read'; readonly text: string }

/** Whether the scene declares roles, as its catalogue summary says. World reads planning values only from scenes without them. */
export const declaresRoles = (scene: ModuleResourceDescriptor): boolean => scene.summary.some(item => item.key === 'roles')
/** Said before any read: picking a role would not change it. */
export const rolesOffer: SceneOffer = { state: 'not-read', text: 'Planning does not read simulations with roles' }

/**
 * A new plan's window beside a scene: five days from the hour of the scene's simulation time, the hour rule of
 * "Align the window to the simulation" (edit-forms.ts alignWindowEdit), so plan and World speak of the same days.
 */
export const windowBesideScene = (simulationAt: string): { readonly start: string; readonly end: string } => {
  const hour = Math.floor(Date.parse(simulationAt) / 3_600_000) * 3_600_000
  return { start: new Date(hour).toISOString(), end: new Date(hour + 5 * 86_400_000).toISOString() }
}

const ownFigures = 'A plan can still use the planner\'s own figures.'
const sentence = (text: string): string => text.trim().replace(/\.?$/, '.')

export const sceneOfferText = (offer: SceneOffer): string => {
  if (offer.state === 'reading') return 'Looking at what Planning can read in this simulation…'
  if (offer.state === 'not-read') return `${sentence(offer.text)} ${ownFigures}`
  const total = offer.kinds.reduce((sum, entry) => sum + entry.count, 0)
  if (total === 0) return `This simulation has nothing Planning can read. ${ownFigures}`
  const kinds = offer.kinds.map(entry => `${entry.kind.replaceAll('-', ' ')}: ${entry.count}`).join(', ')
  return `Planning can read ${total} ${total === 1 ? 'item' : 'items'} in this simulation (${kinds}). A plan can also use the planner's own figures.`
}

/** A search page holds at most 20 items; World's index is read page by page, this many pages at most. */
const indexPages = 50

export const createLibraryActions = (client: PlanningClient, progress: Progress = () => {}) => {
  /**
   * Reads the new plan's World values with the refresh the plan screen uses after linking. A refused read leaves
   * the plan linked with its values not read: it opens all the same, and the plan screen beside its scene reads
   * them again when it opens and shows the refusal there.
   */
  const readValues = async (plan: string, revision: number): Promise<void> => {
    progress('Reading World values…')
    try { await client.refresh(plan, revision) } catch { /* The plan screen reads again on open and says why (readsOnOpen). */ }
  }
  return {
    /**
     * A Definition planning.plan.create starts on its own. Beside a scene it is created with a plan edit naming
     * the scene, then its World values are read; the plan's id is returned to open.
     */
    start: async (definition: ModuleDefinitionDescriptor, scene: string | null): Promise<string> => {
      if (scene === null) return (await client.create(definition)).result.plan.id
      progress('Starting the plan…')
      const edits: Edit[] = [{ edit: 'plan', scene }]
      const created = (await client.create(definition, edits)).result.plan
      await readValues(created.id, created.revision)
      return created.id
    },
    /**
     * A plan from empty: name, window, zone and grid at create, then the goals in the plan's own currency.
     * Beside a scene the create also names the scene, and the World values are read last.
     */
    startBlank: async (blank: ModuleDefinitionDescriptor, form: PlanForm, scene: string | null): Promise<string> => {
      const first = planEdits(form)
      if (!first.ok) throw new Error(first.problems.join(' '))
      const created = (await client.create(blank, [first.edits[0]!, ...scene === null ? [] : [{ edit: 'plan' as const, scene }]], form.grid)).result.plan
      const summary = summaryDataSchema.parse((await client.read(created.id, { section: 'summary' })).sections.find(section => section.id === 'summary')?.data)
      const goals = goalsEdit(form.goals, summary.settings.currency)
      if (!goals.ok) throw new Error(goals.problems.join(' '))
      const saved = await client.edit(created.id, created.revision, { edits: [...goals.edits] })
      if (scene !== null) await readValues(created.id, saved.plan.revision)
      return created.id
    },
    /** The guided plan of this scene's prepared scene: Planning opens it for this scene, creating it once, with its World values. */
    openGuided: async (definition: ModuleDefinitionDescriptor, scene: string): Promise<string> => {
      progress('Opening this scene\'s plan…')
      return (await client.createDemo(definition, scene)).result.plan.id
    },
    /** World's planning index of this scene, every page, counted by kind; a refusal in its own words. */
    sceneOffer: async (scene: string): Promise<SceneOffer> => {
      try {
        const kinds = new Map<string, string>()
        let latest: number | null = null
        let cursor: string | undefined
        for (let pages = 0; pages < indexPages; pages += 1) {
          const page = await client.facts(scene, { limit: 20, ...(cursor === undefined ? {} : { cursor }) })
          // An item may continue on the next page under the same locator: it is counted once.
          for (const item of page.items) {
            kinds.set(item.locator, item.kind)
            for (const fact of item.facts) latest = Math.max(latest ?? Date.parse(fact.at), Date.parse(fact.at))
          }
          cursor = page.more
          if (cursor === undefined) {
            const counts = new Map<string, number>()
            for (const kind of kinds.values()) counts.set(kind, (counts.get(kind) ?? 0) + 1)
            return {
              state: 'read',
              kinds: [...counts].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind)),
              simulationAt: latest === null ? null : new Date(latest).toISOString(),
            }
          }
        }
        return { state: 'not-read', text: 'World kept answering with more items, so they were not all counted' }
      } catch (cause) { return { state: 'not-read', text: refusalText(cause) } }
    },
  }
}
