// What `startSession` is given, and the session it gives: the whole face a server and a test work with.

import type { Definitions } from './definitions.ts'
import type { Named } from './data.ts'
import type { EngineCode, Later, Program } from './engine.ts'
import type { LogLines } from './lines.ts'
import type { Answer, Definition, FileForm, Limits, Listed, Refused } from './form.ts'
import type { Has, May } from './may.ts'
import type { LookMessage, RequestMessage } from './messages.ts'

/** Who an agent is, as the server says (83): `person one`, or `{ agent: 'ai ada', for: 'one' }` for an AI and the person it comes
 *  for (84). What an agent keeps lies under the name after `for`, and a person's under their own. An AI that comes for nobody
 *  keeps nothing under `agent/`. */
export type Agent = string | { readonly agent: string; readonly for?: string }

/** Real time, which the package never makes: the one port for how long an engine is waited for (37) and how fast the time runs (33). */
export type RealTime = {
  /** Real seconds, counted from anywhere. */
  now(): number
  /** Calls `does` after so many real seconds, unless what it gives is called before. */
  after(seconds: number, does: () => void): () => void
  /** The stated number of real seconds within which an engine is done. */
  readonly 'an engine has': number
  /** The same for its start, when its session starts or wakes too: some work out there what they need later. One that has a program is held to
   *  the other number there too: what it waits for is that program's answer. */
  readonly 'an engine has to begin': number
}

/** What is read of a file: from one byte up to and without another; left out: from its first, to its end. Where one is past its end it
 *  fails, as `partOf` says it. `listed`: not the file itself is read, which is a list, but this one of those it says. */
export type PartOfFile = { readonly from?: number; readonly to?: number; readonly listed?: string }

/** `ended`: kept once it has ended, and before `next` gives undefined, with how: `with exit code 3`, or `by the signal SIGSEGV`. Agents are
 *  told it: no word of the program is in it. `end`: kept once it is gone. */
export type ProgramRuns = Omit<Program, 'file'> & { readonly ended: Promise<string>; readonly end: () => Promise<void> }

export type Given = {
  /** Where the definitions lie. */
  readonly definitions: Definitions
  /** The code the server has, by the name a definition says under `engine` (21, 23). */
  readonly code?: Named<EngineCode>
  /** How a file is read that an engine's definition names: the one with this checksum, or it fails. The session reads no file itself. */
  readonly files?: (file: FileForm, part?: PartOfFile) => Later<Uint8Array>
  /** Starts a program that a definition names under `engine`, held to its checksum and, of a list, to that of each file; `which` of them
   *  is run. It fails in the words the engine then stands with. Left out: the server has none. */
  readonly programs?: (program: FileForm, which: string | undefined, sent: readonly string[]) => Promise<ProgramRuns>
  /** Asked before so many programs are started together: when a session starts or goes on, and at a change. It gives why not, and then none is
   *  started; or keeps room for them until what it gives is called. Left out: there is room for any. */
  readonly 'room for programs'?: (many: number) => Promise<Refused | (() => void)>
  /** Reads a file that the list of a program says, held to its checksum as the list is to its own. Left out: the server has none. */
  readonly 'program files'?: (program: FileForm, name: string) => Promise<Uint8Array>
  /** What only whoever runs the server is told: why an engine failed whose work a program does. */
  readonly tells?: (words: string) => void
  /** The name of the session: one part. The server gives it (55). */
  readonly name: string
  /** Who starts it (83). */
  readonly by: Agent
  /** The scenario that is requested: the name of a definition (89). A session that rests goes on where this is `session/` and the
   *  name of the session: then `by` is whoever comes, and the session still says who started it (78). */
  readonly scenario: string
  /** What a person or an AI may in this session now, while it is of this scenario (its name with no number), by its written name: an AI as much as the person it comes for. No engine is looked up. Left out:
   *  everybody may take any role that is for them, and whoever started the session is in charge. */
  readonly may?: (agent: string, scenario: string) => Has
  /** What a person may with what another one kept, by its name, with a number where one was named: `use`, to start it, look at it and take it in; `change`, to keep under its name too; `in
   *  charge`, to say who may. With no person: whoever comes for nobody. Undefined: nothing, and to them there is none. Left out: nobody comes to what another kept. */
  readonly 'may with'?: (name: string, person: string | undefined) => May | undefined
  /** Asked before something is kept under the name of an agent, and also where that is only tried: why not, or what whoever keeps it is told beside. */
  readonly 'may keep'?: (definition: Definition, agent: string) => Promise<Refused | string | undefined>
  /** The session's own step, in seconds of its time: the engines are called to compute up to each step. Left out: 1. */
  readonly step?: number
  /** The limits of whoever runs the server (68). A scenario says less and never more. Left out: only what the scenario says holds. */
  readonly limits?: Limits
  /** How many bytes the lines of the session have together at most, as they are written, those of its logs not counted. Left out: any number. */
  readonly 'lines have'?: number
  /** For how many real seconds a request that says only that it stays open does, unless it is sent again (105). Left out: until whoever sent it ends it or is gone. */
  readonly 'held for'?: number
  /** How many requests of engines are carried out in one turn: the engine whose request is one more stands. Left out: a hundred. */
  readonly 'engines request'?: number
  /** How many signs are written down of what was sent with a request that was refused. Left out: all. */
  readonly 'a refusal keeps'?: number
  /** Where the lines of the logs of this session lie. Left out: in memory. */
  readonly logs?: LogLines
  /** Called when every engine has started and computed for the first time, before what they then request is carried out: what the session takes is in use by then. */
  readonly 'has begun'?: () => void
  /** What is written beside each line, and beside nothing else: the real time in UTC, in whole seconds, and the name of the release that runs, where it has
   *  one. No engine is told it, and nothing that is carried out is otherwise because of it. Left out: neither is known, and nothing is said of it. */
  readonly stamps?: { readonly now: () => string; readonly release?: string }
  /** Left out: an engine is waited for without limit, and the time is taken to run as fast as its speed says. */
  readonly 'real time'?: RealTime
}
export type LookSent = Omit<LookMessage, 'do' | 'session'>
export type RequestSent = Omit<RequestMessage, 'do' | 'session'>
export type Told = (answer: Answer) => void
export type Session = {
  readonly name: string
  readonly is: 'running' | 'resting' | 'ended'
  /** False while it runs and an engine of it would not begin from what was kept. */
  readonly goesOn: boolean
  /** A message from an agent the server has let in: a look or a request that names this session. It is checked, and refused
   *  whole where it is not understood (106). Messages are carried out in the order they arrive (61);
   *  only a look that is not held open waits for no engine that computes or carries out an action, but for what its agent requested before (92).
   *  `told` is given each later answer of a look that stays open (92). `until` ends what stays open: whoever let the agent in
   *  aborts it when the agent is gone. A look that stays open with no `until` holds the session: it never rests. */
  send(agent: Agent, message: unknown, told?: Told, until?: AbortSignal): Promise<Answer>
  /** A look, with `do` and `session` filled in. */
  look(agent: Agent, look?: LookSent, told?: Told, until?: AbortSignal): Promise<Answer>
  /** A request, with `do` and `session` filled in. */
  request(agent: Agent, request: RequestSent, until?: AbortSignal): Promise<Answer>
  /** Real seconds pass. The time runs as its speed says, and never ahead of an engine (33). A session in which no agent has
   *  looked or requested for as long as its scenario says rests, runs on or ends (78, 79); a look or a request lets it go on.
   *  An agent is let go from a role that says so, after so many real seconds with no look and no request from that role (53).
   *  With `real time` given, the time runs for at most these seconds of it: pass the seconds that went by since the last call. */
  pass(seconds: number): Promise<void>
  /** The session rests now, whether or not it was left (78): it is written whole through the definitions, and goes on when an agent
   *  comes again, or when it is started under its own name after the server was stopped. What stays open ends. */
  rest(): Promise<void>
  /** The session is written as if it rested now, over what was written before, and runs on: what is open stays open. After the
   *  server stopped with no rest, the session is started under its own name and goes on from there. */
  write(): Promise<void>
  /** Whether so many seconds of its time have begun anew since it last kept itself or went on. While an engine stands it does not. */
  isToKeepItself(every: number): boolean
  /** The session keeps itself, to be set back to (76): the later ones go, and then the oldest above `held`. `writes`: and it is written,
   *  as `write` does it; the engines give what they carry once for both. An engine that does not give it is told, and nothing is kept. */
  keepItself(held: number, writes?: boolean): Promise<readonly { readonly engine: string; readonly why: string }[]>
  /** Whoever holds the definitions let go of this one, which the session had kept of itself. */
  wasLetGo(name: string): void
  /** What agents may was changed, or its time has come: whoever may not have a role any more is let go from it, and told so. */
  afterRights(): Promise<void>
  /** Whether something was kept under this name and number from this session, as far as its lines go back: it was in it. */
  keptHere(name: string): boolean
  /** The names, with numbers, of the definitions its components are of now, each once. None while it rests. */
  definitionsIn(): readonly string[]
  /** Each role by its full name: who has it, and what one has to be let in for to take it. While the session rests: the roles that somebody has, and no `needs`. */
  roles(): ReadonlyMap<string, { readonly 'taken by': readonly string[]; readonly needs?: May }> | undefined
  /** How a look with no session tells this one to an agent (87): undefined where the agent neither started it nor has a role in
   *  it, and when it has ended. It lets nothing go on. */
  listed(agent: Agent): Listed | undefined
}
/** The answer to start (89), and the session where it was done. */
export type Started = { readonly answer: Answer; readonly session?: Session }
