import { describe, expect, test } from 'bun:test'
import {
  EDIT_TOKEN_REFUSED_TEXT, FOLLOW_EVERY_MS, LAPSED_TEXT, NOT_SENT_TEXT, NO_SUCH_SCENE_TEXT, OTHER_SITE, editTokenKey, followVersions, followedText, keepInScene,
  newestVersion, openScene, planningFrameQuery, readSceneAddress, sceneHeading, sceneTextPath, sessionAddress, sessionTextPath, takeEditToken, whenShown,
  type SceneAddress, type SessionShown,
} from './scene-page.ts'

// A World that answers as the contract (world/scenes-and-sessions.md) says: scenes by id, sessions made one per start.
const world = (scenes: Record<string, { version: number; label?: string } | 'not-sent'>, other: ReadonlyArray<string> = []) => {
  const calls: Array<{ method: string; path: string; body: unknown; headers: Record<string, string> }> = []
  const sessions = new Map<string, { scene: string; version: number }>()
  const error = (status: number, code: string, message: string, details?: unknown) =>
    Response.json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, { status })
  const fetch = async (input: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET'
    const headers = Object.fromEntries(new Headers(init?.headers).entries())
    calls.push({ method, path: input, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined, headers })
    if (input.startsWith(OTHER_SITE)) {
      const id = decodeURIComponent(input.slice(`${OTHER_SITE}/api/scenes/`.length))
      if (id.startsWith('unsent-')) return error(404, 'not_sent', `Nothing has been sent to scene ${id} yet`)
      return other.includes(id) ? Response.json({ arranged: { id }, told: { version: 1 } }) : error(404, 'scene_not_found', `No scene ${id}`)
    }
    const versions = input.match(/^\/api\/scenes\/([^/]+)\/versions$/)
    if (versions !== null) {
      const stored = scenes[decodeURIComponent(versions[1]!)]
      if (stored === undefined) return error(404, 'scene_not_found', 'No such scene')
      const newest = stored === 'not-sent' ? -1 : stored.version
      return Response.json({ scene: versions[1], versions: Array.from({ length: newest + 1 }, (_, version) => ({ version, at: '2026-12-22T10:00:00.000Z' })) })
    }
    const [, scene, , session] = input.match(/^\/api\/scenes\/([^/]+)(\/sessions(?:\/([^/]+))?)?$/)!.map(part => part === undefined ? part : decodeURIComponent(part))
    const stored = scenes[scene!]
    if (stored === undefined) return error(404, 'scene_not_found', `No scene ${scene}`)
    if (input.endsWith('/sessions') && method === 'POST') {
      if (stored === 'not-sent') return error(409, 'not_sent', `Nothing has been sent to scene ${scene} yet: send the scene's file first`)
      const id = `scene-${crypto.randomUUID()}`
      sessions.set(id, { scene: scene!, version: stored.version })
      return Response.json({ scene, session: id, from: { scene, version: stored.version }, door: {}, view: `/?scene=${scene}&session=${id}` }, { status: 201 })
    }
    if (session !== undefined) {
      const found = sessions.get(session)
      if (found === undefined || found.scene !== scene) return error(404, 'session_not_found', `Scene ${scene} has no session ${session}`)
      return Response.json({ scene, session, from: { scene, version: found.version }, door: {}, view: `/?scene=${scene}&session=${session}` })
    }
    if (stored === 'not-sent') return error(404, 'not_sent', `Nothing has been sent to scene ${scene} yet`)
    return Response.json({ arranged: { id: scene, ...(stored.label === undefined ? {} : { label: stored.label }) }, told: { version: stored.version } })
  }
  return { fetch, calls, sessions }
}

const address = (search: string): SceneAddress => readSceneAddress(search)!

describe('the scene page', () => {
  test('reads its address: the scene, the session, the roles, and every other word kept as it stands', () => {
    expect(readSceneAddress('?guide=start')).toBeNull()
    expect(readSceneAddress('?scene=')).toBeNull()
    const read = address('?scene=supply-run&session=scene-1&roles=a,b&agents=room-1&planning=library')
    expect([read.scene, read.session, read.roles, read.rest.toString()]).toEqual(['supply-run', 'scene-1', 'a,b', 'agents=room-1&planning=library'])
    expect(sessionAddress(address('?scene=supply-run&roles=a&agents=room-1'), 'scene-2')).toBe('/?scene=supply-run&session=scene-2&roles=a&agents=room-1')
  })

  test('a scene link starts one session once the page is visible, and two openings give two sessions', async () => {
    const site = world({ 'supply-run': { version: 0, label: 'Supply run' } })
    const listeners = new Map<string, () => void>()
    const document = {
      visibilityState: 'hidden' as DocumentVisibilityState, prerendering: true,
      addEventListener: (type: string, listener: () => void) => { listeners.set(type, listener) },
      removeEventListener: (type: string) => { listeners.delete(type) },
    }
    let shown = false
    void whenShown(document as never).then(() => { shown = true })
    document.visibilityState = 'visible'; listeners.get('visibilitychange')!()
    await Bun.sleep(0)
    expect(shown).toBe(false) // still prerendering
    document.prerendering = false; listeners.get('prerenderingchange')!()
    await Bun.sleep(0)
    expect(shown).toBe(true)
    expect(listeners.size).toBe(0)
    expect(site.calls).toEqual([])

    const first = await openScene(address('?scene=supply-run'), { fetch: site.fetch, query: '?scene=supply-run', hash: '' })
    const second = await openScene(address('?scene=supply-run'), { fetch: site.fetch, query: '?scene=supply-run', hash: '' })
    expect(site.calls.filter(call => call.method === 'POST').map(call => [call.path, call.body])).toEqual([
      ['/api/scenes/supply-run/sessions', {}], ['/api/scenes/supply-run/sessions', {}],
    ])
    expect(first).toMatchObject({ kind: 'session', scene: 'supply-run', version: 0, label: 'Supply run', notice: null })
    expect(second.kind === 'session' && first.kind === 'session' && second.session !== first.session).toBe(true)
    expect(sceneHeading(first as never)).toBe('Supply run · version 0')
  })

  test('a session link joins its session without starting one; a lapsed one gives a fresh session, said once', async () => {
    const site = world({ 'supply-run': { version: 2 } })
    const started = await openScene(address('?scene=supply-run'), { fetch: site.fetch, query: '', hash: '' })
    if (started.kind !== 'session') throw new Error('no session')
    site.calls.length = 0
    expect(await openScene(address(`?scene=supply-run&session=${started.session}`), { fetch: site.fetch, query: '', hash: '' }))
      .toEqual({ kind: 'session', scene: 'supply-run', session: started.session, version: 2, label: null, notice: null })
    expect(site.calls.some(call => call.method === 'POST')).toBe(false)

    const lapsed = await openScene(address('?scene=supply-run&session=scene-gone'), { fetch: site.fetch, query: '', hash: '' })
    expect(lapsed).toMatchObject({ kind: 'session', scene: 'supply-run', notice: LAPSED_TEXT })
    expect(lapsed.kind === 'session' && lapsed.session !== 'scene-gone' && site.sessions.has(lapsed.session)).toBe(true)
  })

  test('the edit fragment is taken out of the address and kept in this tab; Keep sends PUT {session} with Edit-Token', async () => {
    const kept = new Map<string, string>()
    const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value) } }
    const token = crypto.randomUUID()
    expect(takeEditToken('s1', `#edit=${token}`, storage)).toEqual({ token, hash: '' })
    expect(kept.get(editTokenKey('s1'))).toBe(token)
    expect(editTokenKey('s1')).toBe('edit-token:s1')
    // A reload has no fragment and keeps editing; another scene has no token.
    expect(takeEditToken('s1', '', storage)).toEqual({ token, hash: '' })
    expect(takeEditToken('s2', '', storage)).toEqual({ token: null, hash: '' })
    expect(takeEditToken('s3', `#edit=${token}&x=1`, null)).toEqual({ token, hash: '#x=1' })
    // The session link the page shows carries no token.
    expect(sessionAddress(address('?scene=s1'), 'scene-9')).not.toContain(token)

    const sent: Array<{ path: string; method: string; headers: Headers; body: unknown }> = []
    const answers = [
      Response.json({ scene: 's1', version: 3, changes: { came: [], gone: [], other: ['told.notes'] } }),
      Response.json({ error: { code: 'edit_token', message: 'Wrong token' } }, { status: 403 }),
      Response.json({ error: { code: 'version', message: 'Old', details: { version: 4 } } }, { status: 409 }),
      Response.json({ error: { code: 'faults', message: 'Two faults', details: { faults: [{ text: 'a: is wrong', code: 'x' }, { text: 'b: is missing' }] } } }, { status: 422 }),
    ]
    const fetch = async (input: string, init?: RequestInit) => {
      sent.push({ path: input, method: init?.method ?? 'GET', headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) })
      return answers.shift()!
    }
    expect(await keepInScene('s1', 'scene-9', token, fetch)).toEqual({ kind: 'kept', version: 3 })
    expect(sent[0]).toMatchObject({ path: '/api/scenes/s1', method: 'PUT', body: { session: 'scene-9' } })
    expect([sent[0]!.headers.get('edit-token'), sent[0]!.headers.get('content-type')]).toEqual([token, 'application/json'])
    expect(await keepInScene('s1', 'scene-9', 'wrong', fetch)).toEqual({ kind: 'refused', text: EDIT_TOKEN_REFUSED_TEXT })
    expect(await keepInScene('s1', 'scene-9', token, fetch)).toMatchObject({ kind: 'refused', text: expect.stringContaining('version 4') })
    expect(await keepInScene('s1', 'scene-9', token, fetch)).toEqual({ kind: 'refused', text: 'Nothing was kept: a: is wrong; b: is missing' })
  })

  test('the edit link follows the scene: a newer version starts one fresh session of it; the version the page kept, or a hidden page, starts none', async () => {
    const scenes: Record<string, { version: number }> = { s1: { version: 2 } }
    const site = world(scenes)
    expect(await newestVersion('s1', site.fetch)).toBe(2)
    let shown = await openScene(address('?scene=s1'), { fetch: site.fetch, query: '', hash: '' }) as SessionShown
    const first = shown.session
    let kept = 0, visible = true
    const turns: Array<() => void> = [], waits: number[] = []
    const timer = (action: () => void, ms: number) => { turns.push(action); waits.push(ms); return () => { turns.splice(turns.indexOf(action), 1) } }
    const turn = async () => { turns.shift()!(); for (let i = 0; i < 100 && turns.length === 0; i++) await Bun.sleep(1) }
    const stop = followVersions({
      scene: 's1', fetch: site.fetch, seen: () => Math.max(shown.version, kept), visible: () => visible, timer,
      newer: async () => { shown = await openScene(address('?scene=s1'), { fetch: site.fetch, query: '', hash: '' }) as SessionShown },
    })
    const posts = () => site.calls.filter(call => call.method === 'POST').length
    await turn()
    expect([posts(), shown.session]).toEqual([1, first])
    scenes.s1!.version = 3
    await turn()
    expect([posts(), shown.version, shown.session !== first]).toEqual([2, 3, true])
    await turn()
    expect(posts()).toBe(2)
    // The version this page kept is its own session already.
    kept = 4; scenes.s1!.version = 4
    await turn()
    expect(posts()).toBe(2)
    // A page out of sight asks nothing.
    visible = false; scenes.s1!.version = 5
    const asked = site.calls.length
    await turn()
    expect(site.calls.length).toBe(asked)
    expect(waits.every(ms => ms === FOLLOW_EVERY_MS) && FOLLOW_EVERY_MS >= 1000 && FOLLOW_EVERY_MS <= 2000).toBe(true)
    stop()
    expect(turns).toEqual([])
    expect(followedText(3)).toBe('The scene changed: this is a fresh session of version 3, from the beginning.')
  })

  test('"Read" opens the session as text, "Read the scene" the scene', () => {
    expect(sessionTextPath('s 1', 'scene-9')).toBe('/api/scenes/s%201/sessions/scene-9/text')
    expect(sceneTextPath('s 1')).toBe('/api/scenes/s%201/text')
  })

  test('a scene this site does not hold is asked of the other site and opened there with the same query and fragment', async () => {
    const site = world({}, ['room-7'])
    expect(await openScene(address('?scene=room-7'), { fetch: site.fetch, query: '?scene=room-7', hash: '#edit=t' }))
      .toEqual({ kind: 'elsewhere', href: `${OTHER_SITE}/?scene=room-7#edit=t` })
    expect(site.calls.map(call => `${call.method} ${call.path}`)).toEqual(['POST /api/scenes/room-7/sessions', `GET ${OTHER_SITE}/api/scenes/room-7`])
    expect(await openScene(address('?scene=nowhere&session=scene-1'), { fetch: site.fetch, query: '?scene=nowhere', hash: '' }))
      .toEqual({ kind: 'refused', text: NO_SUCH_SCENE_TEXT })
    // A scene the other site holds but has not been sent yet is still that site's.
    expect(await openScene(address('?scene=unsent-1'), { fetch: site.fetch, query: '?scene=unsent-1', hash: '#edit=t' }))
      .toEqual({ kind: 'elsewhere', href: `${OTHER_SITE}/?scene=unsent-1#edit=t` })
  })

  test('a scene not sent yet says so in one sentence, and any other refusal in its own words', async () => {
    const site = world({ fresh: 'not-sent' })
    expect(await openScene(address('?scene=fresh'), { fetch: site.fetch, query: '', hash: '' })).toEqual({ kind: 'refused', text: NOT_SENT_TEXT })
    const full = async () => Response.json({ error: { code: 'storage_budget_exceeded', message: 'The sessions are full.' } }, { status: 507 })
    expect(await openScene(address('?scene=supply-run'), { fetch: full, query: '', hash: '' })).toEqual({ kind: 'refused', text: 'The sessions are full.' })
  })

  test('offers the session\'s plans beside it, and the guided demo as Planning\'s page about the session', () => {
    const open = { scene: 'supply-run', session: 'scene-1', planning: null, definition: null, option: null, agents: null }
    expect(planningFrameQuery(open)).toBeNull()
    expect(planningFrameQuery({ ...open, planning: 'library' })).toBe('scene=supply-run&session=scene-1')
    expect(planningFrameQuery({ ...open, planning: 'plan-7', agents: 'room-2' })).toBe('scene=supply-run&session=scene-1&plan=plan-7&agents=room-2')
    expect(planningFrameQuery({ ...open, planning: 'demo', definition: 'nuclear-maintenance-planning', option: 'opt-1' }))
      .toBe('scene=supply-run&session=scene-1&demo=nuclear-maintenance-planning&option=opt-1')
    // The guided demo's link without its definition opens no Planning.
    expect(planningFrameQuery({ ...open, planning: 'demo' })).toBeNull()
  })
})
