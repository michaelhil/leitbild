// Today's room document (shared/scene.ts) as a scene in the one form of every program (shared/components/src/scene.ts),
// and back. A proof that the form holds every room, and the tool that rewrites them once; it goes when the server reads
// scenes itself. What is neither the scene's nor beside it is in DROPPED, with the reason.
import type { Link, Scene, type Settings, type Thing } from "../shared/components/src/index.ts";
import type { Pin } from "../shared/components/src/release.ts";
import { ROOM, SCENE_FORMAT, type SceneDoc } from "../shared/scene.ts";

type Raw = Record<string, any>;
/** What is said about a room, kept beside it: its design decisions, how often it was edited, and which run of another scene
 *  plays on its screens (that belongs to what plays, not to what is arranged). */
export interface Beside { readonly scene: string; readonly version: number; readonly design?: Raw; readonly runs?: Raw }
export const DROPPED: Readonly<Record<string, string>> = {
  "lock": "a scene follows the library; no old builds are kept for it",
};
/** The components Synergon draws itself, from their settings and not from a model. */
export const DRAWN = ["room", "wall", "door", "window", "workstation", "person", "cable-way", "another-scene", "web-page"] as const;
/** A source of content stands among the things, without a place, and a screen points at it; its name may not meet a thing's. */
const SHOWN = "shown.";

const some = (key: string, x: object | undefined) => x !== undefined && Object.keys(x).length > 0 ? { [key]: x } : {};
/** "desk@2" is the desk in its second edition: the same thing otherwise set (a dark top, a larger screen), and no older
 *  build. The edition is a setting like any other until the component offers what it stands for; the first is not said. */
const FIRST = "1";
const split = (release: string): [string, { edition?: string }] => { const [is, edition = FIRST] = release.split("@") as [string, string?]; return [is, edition === FIRST ? {} : { edition }]; };

export function toScene(doc: SceneDoc): { scene: Scene; beside: Beside } {
  const { ceiling, parts: own = {}, ...light } = (doc.lighting ?? {}) as Raw, { sources = {}, shows: on = {}, ...more } = (doc.content ?? {}) as Raw, shows: Raw = Object.fromEntries(Object.entries(on as Raw).map(([id, screens]) => [id, Object.fromEntries(Object.entries(screens as Raw).map(([k, { source, view }]) => [k, { to: SHOWN + source, ...(view !== undefined && { view }) }]))]));
  if (Object.keys(more).length) throw new Error("content: no place for " + Object.keys(more).join(", "));
  // The lamps and the screens of one thing are that thing's settings, wherever it stands.
  const ofThing = (id: string) => ({ ...(own[id] && { light: own[id] }), ...(shows[id] && { shows: shows[id] }) });
  const thing = (id: string, p: Raw): Thing => {
    const { is, kind, label, at, parts, ...x } = p, inner = some("parts", parts && table(parts));
    const out = (type: string, set: Raw, place = at) => ({ is: type, ...(label !== undefined && { label }), ...(place && { at: place }), ...some("set", set), ...inner }) as Thing;
    if (is !== undefined) { const { pose, ...rest } = x; if (Object.keys(rest).length) throw new Error(id + ": no place for " + Object.keys(rest).join(", ")); const [type, edition] = split(is); return out(type, { ...edition, ...pose, ...ofThing(id) }); }
    if (kind === "person") { const { state: { preset, ...state }, drawn_by, aims } = x; return out("person", { ...state, ...(preset !== null && { preset }), ...(drawn_by && { drawn_by: split(drawn_by)[0] }), ...(aims && { reaches: aims }) }); }
    // Its walls are things of the floor, named for life; the room lists them, one for each edge, and another room may list one too.
    if (kind === ROOM) return { is: ROOM, ...(label !== undefined && { label }), at: { pos: [0, 0, 0] }, set: { ...x, walls: Object.keys(parts).map((to) => ({ to })), ...(ceiling && { ceiling }) } } as Thing;
    return out(kind === "tray" ? "cable-way" : kind, x);
  };
  const table = (parts: Raw): Record<string, Thing> => Object.fromEntries(Object.entries(parts).flatMap(([id, p]) => [[id, thing(id, p)], ...(p.kind === ROOM ? Object.entries(p.parts as Raw).map(([w, x]) => [w, thing(w, x)]) : [])]));
  const shown = Object.entries(sources as Raw).map(([id, { kind, label, run: _, ...set }]) => [SHOWN + id, { is: kind === "app" ? "another-scene" : "web-page", label, set }]);
  const runs = Object.fromEntries(Object.entries(sources as Raw).flatMap(([id, s]) => s.run === undefined ? [] : [[id, s.run]]));
  const connections = Object.fromEntries(Object.entries(doc.connections ?? {}).map(([id, { carrier, ...k }]) => [id, { ...k, by: carrier } as Link]));
  const scene = { format: "scene/1", id: doc.id, label: doc.name, conditions: some("light", light), parts: { ...table(doc.parts), ...Object.fromEntries(shown) }, ...some("connections", connections) } as unknown as Scene;
  return { scene, beside: { scene: doc.id, version: doc.version, ...(doc.design && { design: doc.design }), ...some("runs", runs) } };
}

/** The room document a scene came from; `lock`: the builds the library holds now. */
export function toDoc(scene: Scene, beside: Beside, lock: readonly Pin[]): SceneDoc {
  const release = (is: string, edition = FIRST) => lock.find((p) => p.id === is + "@" + edition)?.id, own: Raw = {}, shows: Raw = {}, sources: Raw = {};
  let ceiling: Raw | undefined;
  const part = (id: string, t: Thing): Raw => {
    const x = { ...t.set } as Raw, label = t.label === undefined ? {} : { label: t.label }, at = t.at ? { at: t.at } : {}, inner = t.parts ? { parts: table(t.parts) } : {};
    if (t.is === "person") { const { drawn_by, reaches, ...state } = x; return { kind: "person", ...label, state: { ...state, preset: state.preset ?? null }, ...(drawn_by && { drawn_by: release(drawn_by) }), ...(reaches && { aims: reaches }), ...at }; }
    if (t.is === ROOM) {
      const { ceiling: lights, walls, ...room } = x;
      ceiling = lights;
      return { kind: ROOM, ...label, ...room, parts: Object.fromEntries(walls.map(({ to }: { to: string }) => [to, part(to, scene.parts[to]!)])) };
    }
    if (t.is === "cable-way") return { kind: "tray", ...label, ...x };
    if ((DRAWN as readonly string[]).includes(t.is)) return { kind: t.is, ...label, ...at, ...x, ...inner };
    const { edition, light, shows: on, ...pose } = x;
    if (light) own[id] = light; if (on) shows[id] = Object.fromEntries(Object.entries(on as Raw).map(([k, { to, view }]) => [k, { source: to.slice(SHOWN.length), ...(view !== undefined && { view }) }]));
    return { is: release(t.is, edition), ...label, ...at, pose, ...inner };
  };
  const table = (parts: Readonly<Record<string, Thing>>) => Object.fromEntries(Object.entries(parts).map(([id, t]) => [id, part(id, t)]));
  const things = Object.entries(scene.parts).filter(([id, t]) => !id.startsWith(SHOWN) && t.is !== "wall");
  for (const [id, t] of Object.entries(scene.parts)) if (id.startsWith(SHOWN)) sources[id.slice(SHOWN.length)] = { kind: t.is === "web-page" ? "page" : "app", label: t.label, ...t.set, ...(beside.runs?.[id.slice(SHOWN.length)] && { run: beside.runs[id.slice(SHOWN.length)] }) };
  const parts = table(Object.fromEntries(things)), light = scene.conditions.light as Settings | undefined, lighting = { ...(ceiling && { ceiling }), ...light, ...some("parts", own) };
  return {
    format: SCENE_FORMAT, id: scene.id, name: scene.label, version: beside.version, lock: [...lock], parts,
    ...some("connections", Object.fromEntries(Object.entries(scene.connections ?? {}).map(([id, { by, ...k }]) => [id, { ...k, carrier: by }]))),
    ...some("lighting", lighting), ...(Object.keys(sources).length + Object.keys(shows).length > 0 && { content: { sources, shows } }), ...(beside.design && { design: beside.design }),
  } as unknown as SceneDoc;
}
