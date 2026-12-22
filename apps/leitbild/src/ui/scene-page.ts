// The scene page's own logic (contract world/scenes-and-sessions.md, "The addresses"): what its address names, the
// session it shows, the edit link's token and "Keep in the scene". It touches no page: the caller gives it fetch,
// storage and the document, so it is tested with a fake that answers as the contract says.
//   /?scene=<S>                 starts a session once the page is visible, and the address becomes the session link
//   /?scene=<S>&session=<R>     joins R; a lapsed R gives a fresh session, said once
//   /?scene=<S>#edit=<T>        as the scene link, and the token is kept in this tab for "Keep in the scene"; the page
//                               follows the scene: a new version gives a fresh session of it, from the beginning
// A GET of any of these starts nothing: only this page, once seen, asks for a session.

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** Where a scene this site does not hold may be. */
export const OTHER_SITE = 'https://synergon.mightwork.ai'

export const LAPSED_TEXT = 'That session had ended; this is a fresh one.'
export const NOT_SENT_TEXT = 'Nothing has been sent to this scene yet.'
export const NO_SUCH_SCENE_TEXT = 'There is no such scene on Leitbild or on Synergon.'
export const EDIT_TOKEN_REFUSED_TEXT = 'This edit link is not the scene\'s: nothing was kept. Ask the scene\'s author for its edit link.'

/** The words of the page's address. `rest` keeps every other word (agents, planning, surface, …) as it stands. */
export interface SceneAddress {
  readonly scene: string
  readonly session: string | null
  /** `roles=<set>`: forwarded to World's page of the session. */
  readonly roles: string | null
  readonly rest: URLSearchParams
}

export const readSceneAddress = (search: string): SceneAddress | null => {
  const query = new URLSearchParams(search)
  const scene = query.get('scene')
  if (scene === null || scene === '') return null
  const session = query.get('session')
  const roles = query.get('roles')
  const rest = new URLSearchParams(query)
  for (const word of ['scene', 'session', 'roles']) rest.delete(word)
  return { scene, session: session === '' ? null : session, roles: roles === '' ? null : roles, rest }
}

/** The session link, with the page's other words kept and no fragment: the edit token never shows in it. */
export const sessionAddress = (address: SceneAddress, session: string): string => {
  const query = new URLSearchParams({ scene: address.scene, session })
  if (address.roles !== null) query.set('roles', address.roles)
  for (const [word, value] of address.rest) query.append(word, value)
  return `/?${query}`
}

export const editTokenKey = (scene: string): string => `edit-token:${scene}`

export type TokenStorage = Pick<Storage, 'getItem' | 'setItem'>

/**
 * The edit link's token: `#edit=<T>` is taken out of the address (the caller replaces the address with what this
 * gives) and kept in this tab, so a reload keeps editing. Without a fragment, the token this tab kept, if any.
 */
export const takeEditToken = (scene: string, hash: string, storage: TokenStorage | null): { readonly token: string | null; readonly hash: string } => {
  const fragment = new URLSearchParams(hash.replace(/^#/, ''))
  const given = fragment.get('edit')
  if (given === null || given === '') return { token: storage?.getItem(editTokenKey(scene)) ?? null, hash }
  storage?.setItem(editTokenKey(scene), given)
  fragment.delete('edit')
  return { token: given, hash: fragment.size === 0 ? '' : `#${fragment}` }
}

/** Resolves once the page is visible and not being prerendered: a preview or a background tab starts no session. */
export const whenShown = (document: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'> & { readonly prerendering?: boolean }): Promise<void> =>
  new Promise(resolve => {
    const shown = (): boolean => document.visibilityState === 'visible' && document.prerendering !== true
    if (shown()) return resolve()
    const check = (): void => {
      if (!shown()) return
      document.removeEventListener('visibilitychange', check)
      document.removeEventListener('prerenderingchange', check)
      resolve()
    }
    document.addEventListener('visibilitychange', check)
    document.addEventListener('prerenderingchange', check)
  })

export interface SessionShown {
  readonly kind: 'session'
  readonly scene: string
  readonly session: string
  /** The version the session was made from. */
  readonly version: number
  readonly label: string | null
  /** The one sentence said about this opening (a lapsed session), or null. */
  readonly notice: string | null
}

export type SceneOpening =
  | SessionShown
  /** The other site holds the scene: go there with the same query and fragment. */
  | { readonly kind: 'elsewhere'; readonly href: string }
  /** One sentence for a refusal. */
  | { readonly kind: 'refused'; readonly text: string }

interface Refusal { readonly status: number; readonly code: string | null; readonly message: string | null; readonly details: Record<string, unknown> | null }

const read = async (response: Response): Promise<{ readonly body: unknown; readonly refusal: Refusal | null }> => {
  const body = await response.json().catch(() => null) as { error?: { code?: unknown; message?: unknown; details?: unknown } } | null
  if (response.ok) return { body, refusal: null }
  const error = body?.error
  return {
    body,
    refusal: {
      status: response.status,
      code: typeof error?.code === 'string' ? error.code : null,
      message: typeof error?.message === 'string' ? error.message : null,
      details: typeof error?.details === 'object' && error.details !== null ? error.details as Record<string, unknown> : null,
    },
  }
}

const sentence = (refusal: Refusal): string => refusal.message ?? `Leitbild refused this (${refusal.status}).`

const sessionOf = (body: unknown): { session: string; version: number } => {
  const answer = body as { session?: unknown; from?: { version?: unknown } } | null
  if (typeof answer?.session !== 'string' || typeof answer.from?.version !== 'number') throw new Error('The session answer has no session or version')
  return { session: answer.session, version: answer.from.version }
}

const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
const path = (scene: string): string => `/api/scenes/${encodeURIComponent(scene)}`

/**
 * The session the page shows. A session link joins its session; a lapsed one, or a scene link, starts a fresh
 * session of the newest version. A scene this site does not hold is asked of the other site; `query` and `hash`
 * are the page's own, carried there unchanged.
 */
export const openScene = async (address: SceneAddress, ports: {
  readonly fetch: FetchLike
  readonly query: string
  readonly hash: string
  readonly otherSite?: string
}): Promise<SceneOpening> => {
  const other = ports.otherSite ?? OTHER_SITE
  let notice: string | null = null
  let opened: { session: string; version: number } | null = null
  if (address.session !== null) {
    const joined = await read(await ports.fetch(`${path(address.scene)}/sessions/${encodeURIComponent(address.session)}`))
    if (joined.refusal === null) opened = sessionOf(joined.body)
    else if (joined.refusal.code === 'session_not_found') notice = LAPSED_TEXT
    else if (joined.refusal.code !== 'scene_not_found') return { kind: 'refused', text: sentence(joined.refusal) }
  }
  if (opened === null) {
    const started = await read(await ports.fetch(`${path(address.scene)}/sessions`, json({})))
    if (started.refusal?.code === 'scene_not_found') {
      // The other site holds the scene when it reads it, or when nothing has been sent to it there yet.
      const there = await ports.fetch(`${other}${path(address.scene)}`).then(async response =>
        response.ok || (response.status === 404 && (await read(response)).refusal?.code === 'not_sent'), () => false)
      return there ? { kind: 'elsewhere', href: `${other}/${ports.query}${ports.hash}` } : { kind: 'refused', text: NO_SUCH_SCENE_TEXT }
    }
    if (started.refusal?.code === 'not_sent') return { kind: 'refused', text: NOT_SENT_TEXT }
    if (started.refusal !== null) return { kind: 'refused', text: sentence(started.refusal) }
    opened = sessionOf(started.body)
  }
  const record = await read(await ports.fetch(path(address.scene)))
  const label = (record.body as { arranged?: { label?: unknown } } | null)?.arranged?.label
  return { kind: 'session', scene: address.scene, ...opened, label: record.refusal === null && typeof label === 'string' ? label : null, notice }
}

export type Kept = { readonly kind: 'kept'; readonly version: number } | { readonly kind: 'refused'; readonly text: string }

/** "Keep in the scene": the session as it stands becomes the scene's next version (`PUT {session}` with the token). */
export const keepInScene = async (scene: string, session: string, token: string, fetch: FetchLike): Promise<Kept> => {
  const answer = await read(await fetch(path(scene), {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'Edit-Token': token }, body: JSON.stringify({ session }),
  }))
  if (answer.refusal === null) {
    const version = (answer.body as { version?: unknown } | null)?.version
    if (typeof version !== 'number') throw new Error('The send answer has no version')
    return { kind: 'kept', version }
  }
  const refusal = answer.refusal
  if (refusal.code === 'edit_token') return { kind: 'refused', text: EDIT_TOKEN_REFUSED_TEXT }
  if (refusal.code === 'version') {
    const now = refusal.details?.version
    return { kind: 'refused', text: `The scene is at version ${typeof now === 'number' ? now : 'a newer version'} now, past the one this session was made from: open the edit link again and make the change in its fresh session.` }
  }
  if (refusal.code === 'faults') {
    const faults = refusal.details?.faults
    const texts = Array.isArray(faults) ? faults.flatMap(fault => typeof (fault as { text?: unknown })?.text === 'string' ? [(fault as { text: string }).text] : []) : []
    return { kind: 'refused', text: texts.length === 0 ? sentence(refusal) : `Nothing was kept: ${texts.join('; ')}` }
  }
  return { kind: 'refused', text: sentence(refusal) }
}

/** The one line said when the page follows the scene to its newer version. */
export const followedText = (version: number): string => `The scene changed: this is a fresh session of version ${version}, from the beginning.`

/** How often a page that holds the edit token asks for the scene's versions. */
export const FOLLOW_EVERY_MS = 1500

/** The newest version the scene holds (`GET /api/scenes/<S>/versions`), or null when it holds none. */
export const newestVersion = async (scene: string, fetch: FetchLike): Promise<number | null> => {
  const answer = await read(await fetch(`${path(scene)}/versions`))
  if (answer.refusal !== null) throw new Error(sentence(answer.refusal))
  const versions = (answer.body as { versions?: ReadonlyArray<{ version?: unknown }> } | null)?.versions ?? []
  const numbers = versions.flatMap(entry => typeof entry.version === 'number' ? [entry.version] : [])
  return numbers.length === 0 ? null : Math.max(...numbers)
}

/**
 * At the edit link the page follows the scene: every FOLLOW_EVERY_MS, while the page is visible, it reads the scene's
 * versions, and on a version newer than `seen` it waits for `newer` (which starts a fresh session) before asking again.
 * A failed read is asked again at the next turn. Returns the stop.
 */
export const followVersions = (ports: {
  readonly scene: string
  readonly fetch: FetchLike
  /** The newest version the page shows or kept itself. */
  readonly seen: () => number
  readonly visible: () => boolean
  readonly newer: (version: number) => Promise<void>
  readonly timer?: (action: () => void, ms: number) => () => void
}): (() => void) => {
  const timer = ports.timer ?? ((action, ms) => { const id = setTimeout(action, ms); return () => clearTimeout(id) })
  let stopped = false
  let cancel = (): void => {}
  const turn = async (): Promise<void> => {
    try {
      if (ports.visible()) {
        const newest = await newestVersion(ports.scene, ports.fetch)
        if (!stopped && newest !== null && newest > ports.seen()) await ports.newer(newest)
      }
    } catch { /* asked again at the next turn */ }
    if (!stopped) cancel = timer(() => void turn(), FOLLOW_EVERY_MS)
  }
  cancel = timer(() => void turn(), FOLLOW_EVERY_MS)
  return () => { stopped = true; cancel() }
}

/** The session as people read it, as it stands; opened in a new tab beside "version n". */
export const sessionTextPath = (scene: string, session: string): string => `${path(scene)}/sessions/${encodeURIComponent(session)}/text`
/** The scene as people read it, its newest version; offered where the page holds the edit token. */
export const sceneTextPath = (scene: string): string => `${path(scene)}/text`

/** "Example scene · version 3" */
export const sceneHeading = (shown: Pick<SessionShown, 'label' | 'scene' | 'version'>): string => `${shown.label ?? shown.scene} · version ${shown.version}`

/**
 * The Planning frame's query beside the session, or null when Planning does not show (`planning` absent). The
 * guided demo (`planning=demo&definition=<id>`) is Planning's own page about the session; otherwise the plans
 * (`library`, or one plan's id) show beside it. Planning names the scene page in `scene` and the session in
 * `session`; the Assistant's room goes with it while that shows beside.
 */
export const planningFrameQuery = (open: {
  readonly scene: string
  readonly session: string
  readonly planning: string | null
  readonly definition: string | null
  readonly option: string | null
  readonly agents: string | null
}): string | null => {
  if (open.planning === null) return null
  const query = new URLSearchParams({ scene: open.scene, session: open.session })
  if (open.planning === 'demo') {
    if (open.definition === null) return null
    query.set('demo', open.definition)
    if (open.option !== null) query.set('option', open.option)
  } else if (open.planning !== 'library') query.set('plan', open.planning)
  if (open.agents !== null) query.set('agents', open.agents)
  return query.toString()
}
