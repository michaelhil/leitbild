// The scenario model as code: the form and its checks, the four messages and the answer, what an engine's code is given and
// gives, and a session in memory. Pure: no server, no page, no files, no time and no names of its own making.
// The words are the model's (`concepts.json`); what an AI agent is given is `guide.md`.

export { type Check, type Checked, type Data, type Fault, type Named, same } from './data.ts'
export { SESSION_ACTIONS, type SessionAction, type ComponentName, fullName, isIn, isPart, isOfItself, isSessionAction, keptTime, readAgent, readComponentName,
  readDefinitionName, scenarioOf } from './names.ts'
export { type ActionSpec, type Sort, type SortOf, type Spec, checkData, sortOf } from './spec.ts'
export {
  type Answer, type AnswerFault, type At, type Because, type Definition, type Done, type EngineForm, type FileForm, type LetGo,
    type Line, type Link, type Refused, type RoleForm,
  type Seen, type SeenInside, type SessionForm, type Stands, type UnderRelease, type Use, type Visual, type WhenLeft,
  LIMITS, type Limits, type Listed, checkAnswer, checkDefinition, checkLine, checkSeen, checkUse, inList,
} from './form.ts'
export { FORM, type Keep, type Leave, type LookAtDefinitionsMessage, type LookMessage, type Message, type RequestMessage, type StartMessage,
  type TakeAwayMessage, type TakeIn, checkMessage, checkSent } from './messages.ts'
export { type CarriedOut, type Computed, type Engine, type EngineCode, type EngineRequest, type Later, type Program, type Read, type ReadComponent,
  type Refusal, type Requested, type Variables, isRefusal, partOf, readOf } from './engine.ts'
export { CannotRead, type Definitions, type NotAfter, definitionsInMemory, namesIn, naming } from './definitions.ts'
export { type LogLines, logLinesInMemory } from './lines.ts'
export { toldKept } from './told-kept.ts'
export { definitionOver, isFor, useOver } from './whole.ts'
export { no } from './limits.ts'
export { checkEngine, type EngineTried } from './check-engine.ts'
export type { Agent, Given, PartOfFile, ProgramRuns, RealTime, Session, Started, Told } from './given.ts'
export { listedFrom, startSession } from './session.ts'
export { realTimeInWords, timeInWords } from './text.ts'
export { NOTHING_SAID, type SoFar, atOf, further, metresOfLat, metresOfLon, saysWhere, told } from './where.ts'
export { type ProofKeys, type Proven, checkingKey, makeProof, proofKeys, readProof, whoIs } from './proof.ts'
