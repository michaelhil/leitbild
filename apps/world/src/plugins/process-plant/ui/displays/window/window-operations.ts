import type { SceneId } from '../../../../../core/model/index.ts'
import { querySceneCapability } from '../../../../../ui/scene-client.ts'
import type { ProcessPlantProposal } from '../../../../../engines/plant/laws/operations/proposals.ts'
import { operationClient, type OperationClient } from '../operation/operation-client.ts'
import {
  itemSignals,
  operationNow,
  operationsLogRows,
  pendingProposals,
  type ListedItem,
  type OperationsLogRow,
  type ProposalListEntry,
} from '../operation/operation-presenter.ts'

// What the Plant's tools in the display window's header read, for the Plant
// whose display the window shows: its name (plants.list), its pending
// proposals for the chip, and the operations log view (plan §4.3) while it is
// open. Read through the scene's capabilities as the window's own person:
// control.proposals for the proposals, controls.list for the words of what
// they move, signals.read for the Plant now and the commands and resets on
// the items' signals. Through the browser's operation client; a test passes
// its own.

/** The Plant a window's dialog acts on, fixed when it opens. */
export interface WindowPlant {
  readonly objectId: string
  readonly plantId: string
  readonly label: string
}

/** What the operations log shows of one operation. */
export type LogRow = Omit<OperationsLogRow, 'elapsedMs'>

/** Where a pending proposal is reviewed: its item's World default on the Plant (`<objectId>#<item>`), whose pop-over carries its card. */
export const reviewSubject = (objectId: string, entry: Pick<ProposalListEntry, 'item'>): string => `${objectId}#${entry.item}`

/** The Plant as its dialogs name it, from the scene's Plants. */
export const readWindowPlant = async (sceneId: SceneId, plantId: string): Promise<WindowPlant> => {
  const listed = await querySceneCapability<{ readonly plants: ReadonlyArray<{ readonly id: string; readonly label: string }> }>(sceneId, 'world.process-plant.plants.list', {})
  const plant = listed.plants.find(entry => entry.id === plantId)
  if (plant === undefined) throw new Error(`${plantId} is not a Plant of this scene`)
  return { objectId: plantId, plantId, label: plant.label }
}

const plantRead = async (client: OperationClient, sceneId: SceneId, plantId: string, items: ReadonlyArray<ListedItem>, proposals: ReadonlyArray<ProcessPlantProposal>) => {
  const read = await client.read(sceneId, plantId, [...new Set([...items.flatMap(item => itemSignals(item).map(String)), ...proposals.flatMap(proposal => proposal.evidence.map(cited => String(cited.path)))])])
  return { read, now: operationNow(read.sample, read.units) }
}

/** The Plant's pending proposals as the window's chip lists them; none, and the chip is absent. */
export const readPendingProposals = async (sceneId: SceneId, plantId: string, client: OperationClient = operationClient): Promise<ReadonlyArray<ProposalListEntry>> => {
  const pending = (await client.proposals(sceneId, plantId)).proposals.map(entry => entry.proposal).filter(proposal => proposal.status === 'pending')
  if (pending.length === 0) return []
  const listed = await client.controls(sceneId, plantId, [...new Set(pending.map(proposal => proposal.item))])
  const { now } = await plantRead(client, sceneId, plantId, listed.items, pending)
  return pendingProposals(pending, listed.items, now)
}

/** The operations log view's rows, newest first. */
export const readOperationsLog = async (sceneId: SceneId, plantId: string, client: OperationClient = operationClient): Promise<ReadonlyArray<OperationsLogRow>> => {
  const [listed, held] = await Promise.all([client.controls(sceneId, plantId, null), client.proposals(sceneId, plantId)])
  const proposals = held.proposals.map(entry => entry.proposal)
  const { read, now } = await plantRead(client, sceneId, plantId, listed.items, proposals)
  return operationsLogRows(read.log, proposals, listed.items, now, read.resets)
}
