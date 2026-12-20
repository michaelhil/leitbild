import type { SceneId } from '../../../../../core/model/index.ts'
import { querySceneCapability } from '../../../../../ui/scene-client.ts'
import type { ProcessPlantProposal } from '../../../operations/proposals.ts'
import { operationClient } from '../operation/operation-client.ts'
import {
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
// the controls' paths.

/** The Plant a window's dialog acts on, fixed when it opens. */
export interface WindowPlant {
  readonly objectId: string
  readonly plantId: string
  readonly label: string
}

/** Where a pending proposal is reviewed: its item's World default on the Plant (`<objectId>#<item>`), whose pop-over carries its card. */
export const reviewSubject = (objectId: string, entry: Pick<ProposalListEntry, 'item'>): string => `${objectId}#${entry.item}`

/** The Plant as its dialogs name it, from the scene's Plants. */
export const readWindowPlant = async (sceneId: SceneId, plantId: string): Promise<WindowPlant> => {
  const listed = await querySceneCapability<{ readonly plants: ReadonlyArray<{ readonly id: string; readonly label: string }> }>(sceneId, 'world.process-plant.plants.list', {})
  const plant = listed.plants.find(entry => entry.id === plantId)
  if (plant === undefined) throw new Error(`${plantId} is not a Plant of this scene`)
  return { objectId: plantId, plantId, label: plant.label }
}

const controlPaths = (items: ReadonlyArray<ListedItem>): ReadonlyArray<string> =>
  [...new Set(items.flatMap(item => item.offered.flatMap(entry => [String(entry.control.path), ...(entry.control.state === undefined ? [] : [String(entry.control.state)])])))]

const plantRead = async (sceneId: SceneId, plantId: string, items: ReadonlyArray<ListedItem>, proposals: ReadonlyArray<ProcessPlantProposal>) => {
  const read = await operationClient.read(sceneId, plantId, [...new Set([...controlPaths(items), ...proposals.flatMap(proposal => proposal.evidence.map(cited => String(cited.path)))])])
  return { read, now: operationNow(read.sample, read.units) }
}

/** The Plant's pending proposals as the window's chip lists them; none, and the chip is absent. */
export const readPendingProposals = async (sceneId: SceneId, plantId: string): Promise<ReadonlyArray<ProposalListEntry>> => {
  const pending = (await operationClient.proposals(sceneId, plantId)).proposals.map(entry => entry.proposal).filter(proposal => proposal.status === 'pending')
  if (pending.length === 0) return []
  const listed = await operationClient.controls(sceneId, plantId, [...new Set(pending.map(proposal => proposal.item))])
  const { now } = await plantRead(sceneId, plantId, listed.items, pending)
  return pendingProposals(pending, listed.items, now)
}

/** The operations log view's rows, newest first. */
export const readOperationsLog = async (sceneId: SceneId, plantId: string): Promise<ReadonlyArray<OperationsLogRow>> => {
  const [listed, held] = await Promise.all([operationClient.controls(sceneId, plantId, null), operationClient.proposals(sceneId, plantId)])
  const proposals = held.proposals.map(entry => entry.proposal)
  const { read, now } = await plantRead(sceneId, plantId, listed.items, proposals)
  return operationsLogRows(read.log, proposals, listed.items, now, read.resets)
}
