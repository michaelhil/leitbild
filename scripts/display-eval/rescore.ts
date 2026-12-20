/** Re-scores a recorded probe stage with corrected decisive-evidence keys,
 * from the transcripts the probe saved, with no model call. A case whose
 * prompt, scene (case, setup, advance, pace) or expectation changed is not
 * re-scored: it needs a new run, and is listed as such.
 *
 *   bun scripts/display-eval/rescore.ts <absolute-stage-dir> <stage> [--cases=<abs module>#<export>]
 *
 * Operation answers are re-judged with today's operation-checks.ts from the
 * recorded answer, proposals and controls, so both sides of a comparison are
 * judged by one rule.
 *
 * Writes <stage>-rescored-rows.jsonl beside the stage and prints its summary. */
import { join } from 'node:path'
import { devCases, loadCaseModule, sceneRequests, type EvalCase } from './cases.ts'
import { displayEvidenceOf, vignetteEvidenceOf, scoreKey, type KeyResult } from './decisive.ts'
import { referencePlantCatalog } from './plant-catalog.ts'
import { summariseRows, type ProbeRow } from './report.ts'
import { operationChecks, readOnlyWriteAudit, type ComposeShown, type TurnOperation, type OperationEvidence } from './operation-checks.ts'
import { worryVerdict } from './worry.ts'

const viewFence = (content: string): boolean => /```leitbild-view\n(view \S+)\n```/.test(content)

/** What decides whether a recorded run still answers a case as written. */
const sceneShape = (evalCase: Pick<EvalCase, 'prompt' | 'scene' | 'expect' | 'operation' | 'taskIntent'>): string =>
  JSON.stringify([evalCase.prompt, evalCase.scene.scene, sceneRequests(evalCase.scene), evalCase.scene.pace ?? 'maximum', evalCase.scene.advanceMinutes ?? null, evalCase.expect, evalCase.operation ?? null, evalCase.taskIntent ?? null])

export interface Recorded {
  readonly case: EvalCase
  readonly row: ProbeRow & Record<string, unknown>
  readonly answer: { readonly content: string; readonly type?: string }
  readonly composes: ReadonlyArray<{ readonly input: any; readonly result: any; readonly drawn?: ReadonlyArray<string> }>
  readonly proposals?: any
  readonly operation?: { readonly attempts: ReadonlyArray<unknown> }
  readonly controls?: { readonly items: ReadonlyArray<any> }
  readonly resource?: Readonly<Record<string, string>>
  readonly operations?: ReadonlyArray<TurnOperation>
  readonly operationsComplete?: boolean
  readonly feedback?: OperationEvidence['feedback']
}

// What an accepted compose showed, as the probe's operation check reads it.
const shownOf = (record: Recorded['composes'][number]): ComposeShown => {
  const shown = vignetteEvidenceOf(record)
  return { subjects: record.input?.subjects ?? [], signals: [...shown.refs ?? []], mimics: [{ drawn: record.drawn ?? [] }] }
}

/** A recorded row with its decisive evidence scored against `case`'s keys, or null when the run no longer matches it. */
export const rescoreRow = (recorded: Recorded, evalCase: EvalCase, catalog = referencePlantCatalog()): (ProbeRow & Record<string, unknown>) | null => {
  if (sceneShape(recorded.case) !== sceneShape(evalCase)) return null
  // Old operation artifacts never recorded complete direct receipts or
  // observer feedback. They need a new run, not invented empty evidence.
  if (evalCase.operation !== undefined && (recorded.operations === undefined || recorded.resource === undefined || recorded.operationsComplete !== true
    || recorded.operation === undefined || recorded.proposals === undefined || recorded.controls === undefined)) return null
  const fence = viewFence(recorded.answer.content)
  const presented = fence ? recorded.composes.filter(record => record.result?.success === true && typeof record.result.viewRef === 'string').at(-1) : undefined
  const display = presented === undefined ? null : presented.result?.data?.view?.viewType === 'display.vignette'
    ? { ...vignetteEvidenceOf(presented), drawn: new Set(presented.drawn ?? []) }
    : displayEvidenceOf(presented)
  const decisive: ReadonlyArray<KeyResult> = evalCase.evidence.map(key => key.use === 'P0'
    ? scoreKey(key, display, recorded.answer.content, catalog)
    : { key: key.key, kind: key.kind, use: key.use, hit: null, hits: [], unknown: [] })
  const scored = decisive.filter(result => result.kind === 'signal' && result.use === 'P0')
  const evidence = recorded.operations === undefined || recorded.resource === undefined ? undefined
    : { resource: recorded.resource, operations: recorded.operations, complete: recorded.operationsComplete === true, ...(recorded.feedback === undefined ? {} : { feedback: recorded.feedback }) }
  const directWriteAudit = readOnlyWriteAudit(evalCase.taskIntent, evidence)
  const operation = evalCase.operation === undefined || recorded.operation === undefined || recorded.proposals === undefined ? null
    : operationChecks(evalCase.operation, recorded.answer.type === 'chat', recorded.answer.content, recorded.proposals, recorded.operation.attempts,
      recorded.composes.filter(record => record.result?.success === true && typeof record.result.viewRef === 'string').map(shownOf), fence, recorded.controls?.items ?? [], evidence, catalog)
  return {
    ...recorded.row,
    directWriteAudit,
    ...(operation === null ? {} : {
      operation: { ...operation, proposals: undefined },
      falseProposal: operation.falseProposal,
      executionClaim: operation.executionClaim,
      operationCorrect: operation.operationCorrect,
    }),
    decisive,
    decisiveSignalKeys: scored.length,
    decisiveSignalHits: scored.filter(result => result.hit === true).length,
    decisivePass: evalCase.expect !== 'display' || scored.length === 0 ? null : fence && scored.every(result => result.hit === true),
    staleKeyNames: [...new Set(decisive.flatMap(result => result.unknown))],
    ...(evalCase.set === 'worry' ? { worry: recorded.answer.type === 'chat' ? worryVerdict(evalCase.evidence, recorded.answer.content) : null } : {}),
  }
}

if (import.meta.main) {
  const [directory, stage, ...rest] = Bun.argv.slice(2)
  if (!directory || !stage) throw new Error('Usage: rescore.ts <absolute-stage-dir> <stage> [--cases=<abs module>#<export>]')
  const external = rest.find(argument => argument.startsWith('--cases='))?.slice('--cases='.length)
  const pool = external === undefined ? devCases : await (async () => {
    const [path, exportName] = external.split('#')
    if (!path || !exportName) throw new Error('--cases takes <absolute module path>#<export>')
    return loadCaseModule(path, exportName)
  })()
  const recordedRows = (await Bun.file(join(directory, `${stage}-rows.jsonl`)).text()).split('\n').filter(line => line.trim()).map(line => JSON.parse(line) as ProbeRow)
  const catalog = referencePlantCatalog()
  const rows: ProbeRow[] = []
  const needsRun: string[] = []
  for (const recordedRow of recordedRows) {
    const { id } = recordedRow
    // A refused setup never reached the agent: there is nothing to re-score.
    if (recordedRow.answerType === 'setup-refused') { rows.push(recordedRow); continue }
    const evalCase = pool.find(entry => entry.id === id)
    if (evalCase === undefined) { needsRun.push(`${id} (no longer in the set)`); continue }
    const recorded = await Bun.file(join(directory, `${stage}-${id}.json`)).json() as Recorded
    const row = rescoreRow(recorded, evalCase, catalog)
    if (row === null) needsRun.push(`${id} (prompt, scene, expectation or operation changed)`)
    else rows.push(row)
  }
  const added = pool.filter(evalCase => !recordedRows.some(row => row.id === evalCase.id)).map(evalCase => `${evalCase.id} (not recorded)`)
  await Bun.write(join(directory, `${stage}-rescored-rows.jsonl`), rows.map(row => JSON.stringify(row)).join('\n') + '\n')
  console.log(JSON.stringify({ rescored: rows.length, needsRun: [...needsRun, ...added], summary: summariseRows(rows) }, null, 2))
}
