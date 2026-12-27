// Test support: the frozen flagship case (solve/fixtures/train-a-case.ts) as a plan Definition that only tests
// offer, beside the bundled ones. Planning bundles none for it: the prepared scene it was made for is gone, and
// the operations these tests hold to account are the same for every Definition that starts on its own.
import { bundledPlanDefinitions, definitionRevisionId, planDefinitionDocumentSchema, type PlanDefinition } from '../../definitions/index.ts'
import type { PlanInputs } from '@leitbild/schedule/plan/schema.ts'
import { trainAInputs } from '@leitbild/schedule/solve/fixtures/train-a-case.ts'

const definitionOf = (id: string, inputs: PlanInputs): PlanDefinition => {
  const document = planDefinitionDocumentSchema.parse({
    id, title: 'Plan: Train A work week', inputs,
    description: 'The frozen flagship case: 34 jobs on the Train A pumps and heat exchanger, offered only in tests.',
  })
  return { ...document, revisionId: definitionRevisionId(document) }
}

/** The Train A case as a Definition that starts on its own. */
export const trainACase = definitionOf('train-a-case', trainAInputs())

/** The same case with the World values a refresh would read already in it, for a plan that links no scene. */
export const trainACaseRead = definitionOf('train-a-case-read', trainAInputs({ read: true }))

/** The bundled Definitions and the Train A case, for a harness whose plans need the full case. */
export const withTrainACase: readonly PlanDefinition[] = [...bundledPlanDefinitions, trainACase]
