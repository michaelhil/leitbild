// ```leitbild-view fences become display chips, and the displays of the shown
// room's answers are listed for the Workspace's one process display window.
// A fence becomes a chip only inside a posted AI answer whose own turn
// produced the display; everywhere else (human messages, comparison reruns)
// it is an explicit notice. The Host relays the list and every open request
// to World's window; a display the reader asks to see inline is also framed
// in its answer (inline.ts).
import { addPostRenderProcessor } from '../extensions/post-render-registry.ts'
import { apiFetch, currentWorkspaceId } from '../api-client.ts'
import { $roomMessages, $selectedRoomId } from '../stores.ts'
import { parseViewFenceBody, VIEW_FENCE_LANGUAGE, viewRefFor } from '../../../core/render-validators/view-fence.ts'
import { proposedInTurn } from '../proposal-card/model.ts'
import { citedKeys, createTurnCardsReader, frozenCard, WINDOW_ONLY_MARK, type TurnCardList } from './cards.ts'
import { answerMessage, postedAnswerOf, presentedViewRefs, roomViewFences, viewFenceKey, viewFenceOf, viewListingOf, type PostedAnswer, type ViewFence } from './listing.ts'
import { createViewResolutionCache, resolveViewReference } from './resolve.ts'
import { openView } from './open.ts'
import {
  createViewListPublisher,
  createViewListSync,
  focusedListing,
  inlineHeightRequest,
  inlineHostAnnouncement,
  inlineOpenRequest,
  isViewHostAnnouncement,
  workspaceRoomHref,
  type ViewHostMessage,
} from './host-link.ts'
import { fitInline, inlineFrameWindows, relayInlineOpens } from './inline.ts'
import { citeKeys, createChipHost, fenceNotice, promoteUnhostedChips, showAvailable, showPreparing, showRefused, showUnhosted, type CardViewOpener, type ChipActions, type ChipCard } from './chip.ts'

// Long enough for a burst of re-renders and resolutions to settle into one
// list, short enough that a new answer's display reaches the window at once.
const LIST_SETTLE_MS = 250
// Long enough for a realtime snapshot's refetch of the shown room to restore
// its messages, so the window does not drop displays that are still there.
const LIST_REMOVAL_GRACE_MS = 2_000

const fetchJson = async (path: string): Promise<{ readonly status: number; readonly body: unknown }> => {
  const response = await apiFetch(path)
  return { status: response.status, body: response.status === 200 ? await response.json() : null }
}

// One read of each answer's cards: the frozen card on its chips and the chips for its keys.
const turnCards = createTurnCardsReader(fetchJson)

const resolutions = createViewResolutionCache<ViewFence>(fence =>
  resolveViewReference(fence.ref, { roomId: fence.answer.roomId, turnId: fence.answer.turnId, workspaceId: currentWorkspaceId() }, fetchJson))

// Set once the Host announces itself on this frame document; a reload starts unhosted again.
let hosted = false

// Displays the reader shows inline, by key, for this page's life: an answer
// rendered again (room switch, realtime snapshot) shows them inline again.
const inlineKeys = new Set<string>()

const chipActions: ChipActions = {
  open: listing => openView(listing),
  inlineShown: key => inlineKeys.has(key),
  setInlineShown: (key, shown) => { if (shown) inlineKeys.add(key); else inlineKeys.delete(key) },
}

const postToHost = (message: ViewHostMessage): void => {
  window.parent.postMessage(message, location.origin)
}

const publisher = createViewListPublisher({
  post: postToHost,
  settleMs: LIST_SETTLE_MS,
  removalGraceMs: LIST_REMOVAL_GRACE_MS,
  setTimer: (scene, delayMs) => setTimeout(scene, delayMs),
  clearTimer: timer => clearTimeout(timer as ReturnType<typeof setTimeout>),
})

const syncViewList = createViewListSync({
  room: () => $selectedRoomId.get(),
  fences: roomId => roomViewFences($roomMessages.get()[roomId] ?? []),
  resolve: fence => resolutions.resolve(fence),
  offer: (roomId, views) => publisher.offer(roomId, views),
})

const refreshViewList = (): void => {
  // Unhosted, no window receives the list; the Host's announcement refreshes it.
  if (!hosted) return
  void syncViewList()
}

const settleChip = async (host: HTMLElement, roomId: string, turnId: string, body: string): Promise<void> => {
  // renderMessage renders only messages of the room store, so the answer is there.
  const message = answerMessage($roomMessages.get()[roomId] ?? [], turnId)
  const answer = message === null ? null : postedAnswerOf(message)
  if (message === null || answer === null) {
    showRefused(host, 'view_answer_missing', 'the answer that composed this display is not loaded')
    return
  }
  const parsed = viewFenceOf(answer, body)
  if (parsed.kind === 'invalid') {
    showRefused(host, 'view_reference_invalid', parsed.error)
    return
  }
  const resolution = await resolutions.resolve(parsed.fence)
  if (resolution.kind === 'refused') {
    showRefused(host, resolution.code, resolution.message)
    return
  }
  const listing = viewListingOf(parsed.fence, resolution.envelope)
  // A vignette's chip shows its card; a display that returned none (a plugin's own) keeps the plain chip.
  const read = await turnCards(roomId, turnId)
  const entry = read.kind === 'cards' ? read.cards.find(candidate => candidate.viewRef === viewRefFor(parsed.fence.ref.callId, parsed.fence.ref.key)) : undefined
  // The lines the answer cites lead its card; an answer that proposed an operation reviews it first (its proposal card).
  const card: ChipCard | undefined = read.kind === 'refused' ? { refused: read.message } : entry === undefined ? undefined : frozenCard(entry.card, citedKeys(message.content))
  const context = { proposal: proposedInTurn(message) }
  if (hosted) showAvailable(host, listing, chipActions, card, context)
  else showUnhosted(host, listing, workspaceRoomHref(currentWorkspaceId(), roomId), chipActions, card, context)
}

// Each ⟦k⟧ of a posted answer becomes a chip for the line it cites, from the answer's own turn.
const renderCitedKeys = async (container: HTMLElement): Promise<void> => {
  const roomId = container.dataset.viewRoom
  const turnId = container.dataset.viewTurn
  if (roomId === undefined || turnId === undefined || container.textContent?.includes('⟦k') !== true) return
  const message = answerMessage($roomMessages.get()[roomId] ?? [], turnId)
  const answer = message === null ? null : postedAnswerOf(message)
  const read = await turnCards(roomId, turnId)
  const presented = presentedViewRefs(message?.content ?? '')
  const boards = message === null || answer === null || read.kind !== 'cards' ? new Map<string, CardViewOpener>()
    : await citedBoards(container, read.cards, presented, answer, citedKeys(message.content))
  citeKeys(container, read, presented, boards)
}

/**
 * The cards an answer cites whose view only the window shows (a dashboard's board, R4 §2.6: receipts link to the
 * board, nothing embeds it): each stands under the answer as its frozen card, the cited lines first, its Open opening
 * the board in the window, never inline; a key on it opens the board there at the cited line's section (its `at`).
 */
const citedBoards = async (container: HTMLElement, cards: TurnCardList, presented: ReadonlySet<string>, answer: PostedAnswer, cited: ReadonlyArray<string>): Promise<ReadonlyMap<string, CardViewOpener>> => {
  const boards = new Map<string, CardViewOpener>()
  for (const { viewRef, card } of cards) {
    if (presented.has(viewRef) || !card.items.some(item => cited.includes(item.key))) continue
    const parsed = parseViewFenceBody(`view ${viewRef}`)
    if (parsed.kind !== 'reference') continue
    const fence = { key: viewFenceKey(answer, parsed.ref), answer, ref: parsed.ref }
    const resolution = await resolutions.resolve(fence)
    if (resolution.kind !== 'view' || resolution.envelope.windowOnly !== true) continue
    const listing = viewListingOf(fence, resolution.envelope)
    const host = createChipHost()
    container.append(host)
    const frozen = frozenCard(card, cited, WINDOW_ONLY_MARK)
    if (hosted) showAvailable(host, listing, chipActions, frozen, { proposal: false })
    else showUnhosted(host, listing, workspaceRoomHref(currentWorkspaceId(), answer.roomId), chipActions, frozen, { proposal: false })
    // Where a window shows displays, the cited line's part opens there; outside the Host the line alone shows.
    boards.set(viewRef, at => { if (hosted) openView(focusedListing(listing, at)) })
  }
  return boards
}

const renderViewBlocks = async (container: HTMLElement): Promise<void> => {
  const blocks = container.querySelectorAll<HTMLElement>(`code.language-${VIEW_FENCE_LANGUAGE}`)
  if (blocks.length === 0) return
  const roomId = container.dataset.viewRoom
  const turnId = container.dataset.viewTurn
  const settling: Promise<void>[] = []
  for (const code of blocks) {
    const pre = code.closest('pre') ?? code
    if (roomId === undefined || turnId === undefined) {
      pre.replaceWith(fenceNotice('Live displays appear only in the posted answer that composed them.'))
      continue
    }
    const host = createChipHost()
    showPreparing(host)
    pre.replaceWith(host)
    settling.push(settleChip(host, roomId, turnId, code.textContent ?? '').catch((error: unknown) => {
      showRefused(host, 'view_chip_failed', error instanceof Error ? error.message : String(error))
    }))
  }
  await Promise.all(settling)
}

addPostRenderProcessor('leitbild-view', renderViewBlocks)
addPostRenderProcessor('leitbild-card-keys', renderCitedKeys)

window.addEventListener('message', event => {
  // An inline display says how tall its content is: its frame fits it, hosted or not (W7.3).
  const height = inlineHeightRequest(event, { origin: location.origin, inlineFrames: inlineFrameWindows() })
  if (height !== null) {
    fitInline(event.source, height)
    return
  }
  // An inline display asks for another in the window (C1 E5: a chip or banner label on it): relayed while hosted.
  const open = hosted ? inlineOpenRequest(event, { origin: location.origin, workspaceId: currentWorkspaceId(), inlineFrames: inlineFrameWindows() }) : null
  if (open !== null) {
    postToHost(open)
    return
  }
  if (!isViewHostAnnouncement(event, { origin: location.origin, parent: window.parent, self: window })) return
  // The Host announces once per frame load; a repeated announcement changes nothing.
  if (hosted) return
  hosted = true
  promoteUnhostedChips(document, chipActions)
  relayInlineOpens(frame => frame.contentWindow?.postMessage(inlineHostAnnouncement(), location.origin))
  refreshViewList()
})

$selectedRoomId.listen(() => refreshViewList())
$roomMessages.listen((_messages, _previous, changedRoomId) => {
  // A whole-store replacement (room deleted) names no room; it may have been the shown one.
  if (changedRoomId === undefined || changedRoomId === $selectedRoomId.get()) refreshViewList()
})
