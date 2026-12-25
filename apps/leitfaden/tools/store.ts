// Puts a piece into a folder of the site: its films, its pictures and its own file, each under a name that never changes its content. The last
// thing written is `now.json`, in one move; so a visitor sees the old version or the new one, never a half.
import { createHash, randomBytes } from 'node:crypto'
import { copyFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { type Film } from '../src/film.ts'
import { read } from '../src/form.ts'

export interface Stored { readonly arranged: Record<string, unknown>; readonly films: Record<string, Film>; readonly files: Record<string, string>; readonly version: number; readonly at: string }
/** Everything a piece needs on the site: what is copied from where, and what its own file says. */
export interface Parcel { readonly id: string; readonly copies: ReadonlyArray<{ readonly from: string; readonly to: string }>; readonly stored: Omit<Stored, 'version' | 'at'>; readonly doubts: string[] }
const ID = /^[a-z0-9]{16}$/
/** Sixteen characters that nobody guesses, without those that are read wrongly. */
export const newId = (): string => { const set = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...randomBytes(16)].map(b => set[b % 32]).join('') }
const hashOf = async (path: string): Promise<string> => { const h = createHash('sha256'); for await (const part of Bun.file(path).stream()) h.update(part); return h.digest('hex') }

/** What a film's file is, from its first bytes: the boxes in it, in order. A film that begins with its table can play before it is all there. */
export const boxes = async (path: string): Promise<string[]> => {
  const file = Bun.file(path), out: string[] = []; let at = 0
  while (at < file.size && out.length < 32) {
    const head = new DataView(await file.slice(at, at + 16).arrayBuffer()); if (head.byteLength < 8) break
    const name = String.fromCharCode(...[4, 5, 6, 7].map(i => head.getUint8(i))), size = head.getUint32(0) === 1 && head.byteLength >= 16 ? Number(head.getBigUint64(8)) : head.getUint32(0) || file.size - at
    if (size < 8 || !/^[a-z0-9 ]{4}$/i.test(name)) break
    out.push(name); at += size
  }
  return out
}
const picture = (bytes: Uint8Array): string | undefined => bytes[0] === 0x89 && bytes[1] === 0x50 ? 'png' : bytes[0] === 0xff && bytes[1] === 0xd8 ? 'jpg' : String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP' ? 'webp' : undefined

/** The records of the films that a piece names, from the film kit's folder of finished films. */
export const recordsOf = async (raw: unknown, films: string): Promise<Record<string, Film>> => {
  const parts = (raw as { arranged?: { parts?: Record<string, { is?: string; set?: { film?: string } }> } })?.arranged?.parts ?? {}, out: Record<string, Film> = {}
  for (const part of Object.values(parts)) {
    const name = part?.is === 'film' ? part.set?.film : undefined; if (!name || !/^[\w-]+$/.test(name)) continue
    const file = Bun.file(join(films, name, 'record.json')); if (await file.exists()) out[name] = await file.json() as Film
  }
  return out
}
/** Holds a piece to the form and its files to what they claim. Faults come back as text; without them there is a parcel. */
export const parcel = async (path: string, films: string): Promise<Parcel | string[]> => {
  let raw: { arranged?: Record<string, unknown> }
  try { raw = JSON.parse(await Bun.file(path).text()) } catch (e) { return [`${path} does not read: ${(e as Error).message}`] }
  const records = await recordsOf(raw, films), { piece, faults, doubts } = read(raw, records); if (!piece) return faults
  const copies: { from: string; to: string }[] = [], known: Stored['films'] = {}, files: Record<string, string> = {}, wrong: string[] = []
  /** Takes a file along under the name of its content, and says its address. */
  const own = async (from: string, kind: string, hash?: string): Promise<string> => { const to = `files/${(hash ?? await hashOf(from)).slice(0, 32)}.${kind}`; copies.push({ from, to }); return `/${to}` }
  for (const [name, record] of Object.entries(records)) {
    const from = join(films, name), film = join(from, record.file), hash = await Bun.file(film).exists() ? await hashOf(film) : ''
    if (hash !== record.sha256) { wrong.push(`the film ${name} is not the one its record tells of; let the film kit write the record again`); continue }
    const inside = await boxes(film)
    if (inside[0] !== 'ftyp' || !inside.includes('moov') || !inside.includes('mdat')) wrong.push(`the film ${name} is no MP4`)
    else if (inside.indexOf('moov') > inside.indexOf('mdat')) wrong.push(`the film ${name} has its table at the end and would start late; render it with the table first`)
    const [file, words, still] = await Promise.all([own(film, 'mp4', hash), own(join(from, record.words), 'vtt'), own(join(from, record.still), 'jpg')])
    known[name] = { ...record, file, words, still }
  }
  for (const part of Object.values((raw.arranged!.parts ?? {}) as Record<string, { is: string; set: { picture?: string } }>)) if (part.is === 'picture') {
    const name = part.set.picture!, from = join(dirname(path), name), file = Bun.file(from), kind = await file.exists() ? picture(await file.slice(0, 16).bytes()) : undefined
    if (!kind) { wrong.push(`the picture ${name} is not beside the piece, or is no PNG, JPEG or WebP`); continue }
    if (file.size > 5e6) wrong.push(`the picture ${name} is ${(file.size / 1e6).toFixed(0)} MB; 5 at most`)
    files[name] = await own(from, kind)
  }
  if (piece.id !== undefined && !ID.test(piece.id)) wrong.push('arranged.id: is no address of this site; leave it out and it gets one')
  if (wrong.length) return wrong
  const id = piece.id ?? newId(), arranged = { ...raw.arranged!, id }
  // Only the arrangement goes out. What is told, the brief and the history, stays with its maker.
  if (!piece.id) {
    // Written in where the format stands, so that the rest of the author's file stays as it is.
    const text = await Bun.file(path).text(), put = text.replace(/(\r?\n\s*)?("format"\s*:\s*"[^"]*"\s*,)/, (all, line: string | undefined) => `${all}${line ?? ' '}"id": "${id}",`)
    const kept = (() => { try { return (JSON.parse(put) as typeof raw).arranged?.id === id } catch { return false } })()
    await writeFile(path, kept ? put : `${JSON.stringify({ ...raw, arranged }, null, 1)}\n`)
  }
  return { id, copies, stored: { arranged, films: known, files }, doubts }
}
/** The next version of a piece, or the one that is there if nothing changed. */
export const nextVersion = (p: Parcel, now: Stored | undefined): { readonly version: number; readonly changed: boolean } => {
  const same = now && Bun.deepEquals({ arranged: now.arranged, films: now.films, files: now.files }, JSON.parse(JSON.stringify(p.stored)))
  return { version: (now?.version ?? 0) + (same ? 0 : 1), changed: !same }
}
/** Lays a parcel out in a folder: the data folder of a site, or a parcel on its way to one. */
export const layOut = async (p: Parcel, folder: string, now: Stored | undefined, has: (to: string) => Promise<boolean>): Promise<{ readonly version: number; readonly changed: boolean; readonly sent: number }> => {
  const { version, changed } = nextVersion(p, now); let sent = 0
  for (const { from, to } of p.copies) if (!await has(to)) { await mkdir(dirname(join(folder, to)), { recursive: true }); await copyFile(from, join(folder, `${to}.part`)); await rename(join(folder, `${to}.part`), join(folder, to)); sent += Bun.file(from).size }
  if (!changed) return { version, changed, sent }
  const at = join(folder, 'pieces', p.id), text = JSON.stringify({ ...p.stored, version, at: new Date().toISOString() } satisfies Stored)
  await mkdir(at, { recursive: true }); await writeFile(join(at, `${version}.json`), text); await writeFile(join(at, 'now.part'), text); await rename(join(at, 'now.part'), join(at, 'now.json'))
  return { version, changed, sent }
}
/** Puts a parcel into the data folder of a site on this computer. */
export const putHere = async (p: Parcel, data: string) => {
  const file = Bun.file(join(data, 'pieces', p.id, 'now.json')), now = await file.exists() ? await file.json() as Stored : undefined
  return layOut(p, data, now, to => Bun.file(join(data, to)).exists())
}
