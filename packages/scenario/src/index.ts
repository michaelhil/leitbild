// The scenario model as code: the form and its checks, the four messages and the answer, what an engine's code is given and
// gives, and a session in memory. Pure: no server, no page, no files, no time and no names of its own making.
// The words are the model's (`concepts.json`); what an AI agent is given is `guide.md`.

export { type Check, type Checked, type Data, type Fault, type Named } from './data.ts'
export { SESSION_ACTIONS, type SessionAction, type ComponentName, fullName, isIn, isPart, isSessionAction, readAgent, readComponentName,
  readDefinitionName, scenarioOf } from './names.ts'
export { SORTS, type ActionSpec, type Sort, type SortOf, type Spec, checkData, sortOf } from './spec.ts'
export {
  BECAUSE, type Answer, type AnswerFault, type At, type Because, type Definition, type Done, type EngineForm, type FileForm, type LetGo,
    type Line, type Link, type Refused, type RoleForm,
  type Seen, type SeenInside, type SessionForm, type Stands, type Use, type Visual, type WhenLeft,
  LIMITS, type Limits, type Listed, checkAnswer, checkDefinition, checkLine, checkSeen, checkUse,
} from './form.ts'
export { FORM, type Keep, type Leave, type LookAtDefinitionsMessage, type LookMessage, type Message, type RequestMessage, type StartMessage,
  type TakeAwayMessage, type TakeIn, checkMessage, checkSent } from './messages.ts'
export { type CarriedOut, type Computed, type Engine, type EngineCode, type EngineRequest, type Later, type Read, type ReadComponent,
  type Refusal, type Requested, type Variables, isRefusal, readOf } from './engine.ts'
export { type Definitions, definitionsInMemory } from './definitions.ts'
export { type LogLines, logLinesInMemory } from './lines.ts'
export { definitionOver, useOver } from './whole.ts'
export { checkEngine, type EngineTried } from './check-engine.ts'
export type { Agent, Given, RealTime, Session, Started, Told } from './given.ts'
export { listedFrom, startSession } from './session.ts'
export { type ProofKeys, type Proven, checkingKey, makeProof, proofKeys, readProof, whoIs } from './proof.ts'

import { checked } from './data.ts'
import { agent, componentName, definitionName, nameOrVariable } from './names.ts'
import { action, spec } from './spec.ts'
/** The name of a definition, with or without its number. */
export const checkDefinitionName = checked(definitionName)
/** The name of a component, full or read from where it is said: also a place in the lists of a role. */
export const checkComponentName = checked(componentName)
/** Data of the sort `name`: a component, or `name.variable`. */
export const checkNameOrVariable = checked(nameOrVariable)
/** Who an agent is, written: `person one`, `ai ada`, `engine /plant/unit`. */
export const checkAgent = checked(agent)
/** What a definition says of one property, parameter or variable, and of data sent with an action. */
export const checkSpec = checked(spec)
export const checkAction = checked(action)
