// The scenario model as code: the form and its checks, the four messages and the answer, what an engine's code is given and
// gives, and a session in memory. Pure: no server, no page, no files, no time and no names of its own making.
// The words are the model's (`concepts.json`); what an AI agent is given is `guide.md`.

export { type Check, type Checked, type Data, FAULTS_TOLD, type Fault, type Named, SENT_AGAIN, inOneText, same, wordsIn } from './data.ts'
export { ALL, BIN_ACTIONS, type BinAction, CALL, GROUP, RIGHTS_ACTIONS, type RightsAction, SESSION_ACTIONS, type SessionAction, type ComponentName, fullName, isIn, isGroupName, isPart, isOfItself, isRightsAction, isSessionAction, keptTime, readAgent, readComponentName,
  readDefinitionName, scenarioOf } from './names.ts'
export { type ActionSpec, type Sort, type SortOf, type Spec, checkData, endsOf, sortOf, wordsOfAction } from './spec.ts'
export {
  type Answer, type AnswerFault, type At, type Because, type Definition, type Done, type EngineForm, type FileForm, type LetGo,
    type Line, type Link, type Refused, type RoleForm,
  type Seen, type SeenInside, type SessionForm, type Stands, type UnderRelease, type Use, type Visual, type WhenLeft,
  LIMITS, type Limits, type Listed, type ListedBin, type ListedLimit, type ListedOwn, type Whose, checkAnswer, checkDefinition, checkLine, checkSeen, checkUse, inList,
} from './form.ts'
export { type Changed, type Has, type HasRole, type LetIn, type May, type Now, type Right, EVERYBODY, MAY, comesIn, goIn, groupIn, hasNow, inText, isAtLeast, isOpen, isWord, leave, letIn, letOut, mayComeIn, nextChange, nobodyNew, onlyFor, openTo, opensAt, othersIn, peopleIn, whyNotIn } from './may.ts'
export { type Call, FORM, type GoIn, type Keep, type Leave, type LetOut, type LookAtDefinitionsMessage, type LookMessage, type Message, type RequestMessage, type StartMessage,
  type LimitSaid, type LimitsMessage, type NameMessage, type TakeIn, checkMessage, checkSent } from './messages.ts'
export { type CarriedOut, type Computed, type Engine, type EngineCode, type EngineRequest, type Later, type Program, type Read, type ReadComponent,
  type Refusal, type Requested, type Variables, isRefusal, partOf, readOf } from './engine.ts'
export { CannotRead, type Definitions, type NotAfter, definitionsInMemory, namesIn, naming } from './definitions.ts'
export { type LogLines, logLinesInMemory } from './lines.ts'
export { COMPARES, compares, comparesIn, isSo, sortOfCompare } from './so.ts'
export { toldKept } from './told-kept.ts'
export { definitionOver, mayWith, notForThem, useOver } from './whole.ts'
export { notInTime } from './engines.ts'
export { HELD_BACK, no } from './limits.ts'
export { checkEngine, type EngineTried } from './check-engine.ts'
export type { Agent, Given, PartOfFile, ProgramRuns, RealTime, Session, Started, Told } from './given.ts'
export { listedFrom, rolesWritten, startSession } from './session.ts'
export { realTimeInWords, timeInWords } from './text.ts'
export { MESSAGE_TOOLS, type MessageTool } from './tools.ts'
export { NOTHING_SAID, type SoFar, atOf, further, metresOfLat, metresOfLon, saysWhere, told } from './where.ts'
export { type Administers, type ProofKeys, type Proven, checkingKey, isCalled, makeProof, proofKeys, readProof, whoIs } from './proof.ts'
