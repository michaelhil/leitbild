// Synergon's own rules of a scene in the one form (shared/components/src/scene.ts) that need no library of assets: checked on
// every write and on import, and a stored file that fails them opens read-only with the reason (DESIGN-v6 section 1). A
// malformed file is reported, never thrown on. The package's check of the form (faults) says how a scene and its things are
// written; Synergon answers it what the things it draws offer (room, wall, person …: their component.toml in the common
// library) and what is wrong with a thing's settings taken together (whole, which it gives every check of a scene:
// server/scene-answers.ts). These rules then say where each kind of thing may stand, the ids, how assets, people and
// workstations are placed, the walls the rooms list and the cable ways a connection runs in. What needs the assets'
// library (their joints, frames, ports and seats) the server checks against it.
import { faults, refs, type Settings } from "./components/src/scene.ts";
import { offers, type Offered } from "./components/src/offers.ts";
import { tree } from "./components/src/place.ts";
import { COMMON, read } from "./components/src/reader.ts";
import { body } from "./components/src/sections.ts";
import { aimForm, aimsOf, aimTarget } from "./person-aims.ts";
import { ROOM_PEOPLE_MAX as PEOPLE_MAX } from "./room.ts";
import { CABLING_LIMITS, CABLING_PATTERNS } from "./room-cabling.ts";
import { outlineProblem } from "./room-shape.ts";
import { FLOOR, PART_ID, PART_ID_MAX, plain, reserved, type SceneDoc } from "./scene.ts";
import { toScene } from "./scene-form.ts";
import { DRAWN, SHOWN } from "./scene-reader.ts";

const text = (x: unknown) => typeof x === "string";
const finite = (...xs: unknown[]) => xs.every(x => typeof x === "number" && Number.isFinite(x));
const vec3 = (x: unknown): x is [number, number, number] => Array.isArray(x) && x.length === 3 && finite(...x);
const JOINT = (v: unknown) => Array.isArray(v) ? v.length === 3 && v.every(x => finite(x)) : finite(v);
/** Where each kind of thing may stand: at the root (""), or in a thing of a kind. Every built component is an asset. */
const WHERE: Record<string, string[]> = { "": ["asset", "workstation", "cable-way", "person", "room", "wall", "another-scene", "web-page"], workstation: ["asset"], asset: ["person"], wall: ["door", "window"] };
const kindOf = (is: unknown) => typeof is !== "string" ? "" : (DRAWN as readonly string[]).includes(is) ? is : "asset";

let common: ReturnType<typeof read> | undefined;
/** A scene that plays on a screen of this one. It becomes a scene standing in a scene when both programs share their scenes. */
const ANOTHER_SCENE: Record<string, Offered> = { app: { holds: "text" }, item: { holds: "text" } };
/** What a thing Synergon draws offers (room, wall, person …): its component.toml in the common library. */
export function drawn(is: string): Record<string, Offered> | undefined {
  if (is === "another-scene") return ANOTHER_SCENE;
  common ??= read([COMMON]);
  const c = common.comps.get(is);
  return c && offers(common, c, body(common, is).frames).settings;
}

// people's aims (REVIEW-D m2: read on every write and on import, never thrown on): a standing person's or one's in a chair
// (targets in the room), and a person's at a station (member ids of the station). Each limb's forms are the one table the
// commands' schema is made from (shared/person-aims.ts AIM_FORMS, REVIEW-D-2 I-A), so what a command writes reads back; so
// are the targets' shapes (AIM_TARGETS, REVIEW-D-3 m-2).
export function aimsProblem(aims: unknown, state: boolean): string | undefined {
  if (!plain(aims)) return "a table";
  const target = (t: unknown) => aimTarget(t, state ? "state" : "aims", text);
  for (const [k, v] of Object.entries(aims)) {
    const ok = k === "look" ? target(v) : k === "left_hand" || k === "right_hand" ? aimForm("hand", v, target) : state && (k === "left_foot" || k === "right_foot") ? aimForm("foot", v, target) : false;
    if (!ok) return "malformed at " + k;
  }
  return undefined;
}
/** What is wrong with a thing's settings taken together, in the words the room's own rules use; undefined when nothing is. */
export function whole(is: string, x: Settings): string | undefined {
  const v = x as Record<string, any>, above = (...keys: string[]) => keys.find((k) => v[k] !== undefined && !(v[k] > 0));
  if (is === "room") {
    const low = above("width", "depth", "height", "wall_thickness"), bad = v.width === undefined || v.depth === undefined || v.height === undefined ? "has a width, a depth and a height" : low ? low + " is metres above 0" : v.outline ? outlineProblem(v.outline, v.width, v.depth) : null;
    if (bad) return bad;
    if (v.raised_floor && !(Object.keys(v.raised_floor).length === 1 && v.raised_floor.void >= 0)) return "raised_floor is { void: <metres> }";
    const edges = v.outline?.length ?? 4; return v.walls?.length === edges ? undefined : "lists one wall for each of its " + edges + " edges";
  }
  if (is === "wall") return above("thickness") && "thickness is metres above 0";
  if (is === "door" || is === "window") return v.width === undefined || above("width") ? "width is metres above 0" : v.height < 0 || v.sill < 0 ? "height and sill are metres, 0 or more" : undefined;
  if (is === "person") {
    if (!v.body || !v.posture) return "has a body and a posture";
    const sits = !v.drawn_by, wrong = v.reaches && aimsProblem(aimsOf(v.reaches, sits ? refs(v.reaches)[0]?.to : undefined), sits); return wrong ? "reaches is " + wrong : undefined;
  }
  if (is === "cable-way") {
    if (!CABLING_PATTERNS.way.test(v.way ?? "")) return "way is a lower-case word (tray, trunking, duct, …)";
    if (!(v.points?.length >= 2 && v.points.length <= CABLING_LIMITS.points)) return "has 2 to " + CABLING_LIMITS.points + " points";
    if (!(v.section?.[0] > 0 && v.section[1] > 0)) return "section is [width, height] in metres";
    return v.carries?.length && v.carries.length <= CABLING_LIMITS.carries && v.carries.every((c: string) => CABLING_PATTERNS.system.test(c)) ? undefined : "carries lists the kinds of cable it carries";
  }
  return undefined;
}

/** Why a scene breaks the form or Synergon's own rules: every problem, the form's first (with what the things Synergon draws
 *  offer), then the tree's in walk order (empty: none). A cable, a tray's name or a picture whose thing has gone waits for
 *  it: no problem. */
export function formProblems(scene: unknown): string[] {
  const settings = (is: string) => (DRAWN as readonly string[]).includes(is) ? drawn(is) : undefined;
  const out = faults(scene, { settings, whole }).filter(f => f.code !== "no-part").map(f => f.text);
  if (!plain(scene) || !plain(scene.parts)) return out;
  const t = tree(scene.parts), folded = new Map<string, string>(), kinds = new Map<string, string>();
  let people = 0;
  for (const [id, x] of t.parts) {
    const p = x.part as Record<string, any>, set = (plain(p.set) ? p.set : {}) as Record<string, any>, kind = kindOf(x.is), parent = x.parent === undefined ? "" : kinds.get(x.parent) ?? "?";
    kinds.set(id, kind);
    const say = (s: string) => out.push(id + ": " + s);
    const shown = kind === "another-scene" || kind === "web-page";
    if (shown ? !id.startsWith(SHOWN) : !PART_ID.test(id)) say(shown ? "a source of what the screens show is named " + SHOWN + "<its id>" : "an id is a letter, then letters, digits, hyphens or underscores, at most " + PART_ID_MAX + " in all");
    const fold = id.toLowerCase();
    if (folded.has(fold) && folded.get(fold) !== id) say("the same id as " + folded.get(fold) + " but for case");
    folded.set(fold, id);
    if (reserved(id) && !((kind === "room" || kind === "wall") && parent === "")) say("room and wall-<n> are the room's own ids");
    if (!(WHERE[parent] ?? []).includes(kind)) { say("a " + (kind || "thing without is") + " cannot be " + (parent ? "in a " + parent : "at the root")); continue; }
    if (kind === "asset") {
      if (!text(p.label)) say("label is a text");
      if (!plain(p.at) || p.at.frame !== FLOOR || !vec3(p.at.pos)) say("an asset is placed by its floor datum: at = { pos: [x, y, 0], turn, frame: \"" + FLOOR + "\" }");
      else if (p.at.pos[2] !== 0) say("an asset stands on the floor: at.pos's z is 0");
      const { edition: _e, light: _l, shows: _s, ...joints } = set;
      if (!Object.values(joints).every(JOINT)) say("a joint is set to a number, or three");
      if (Object.keys(plain(p.parts) ? p.parts : {}).length > 1) say("one person per seat");
    } else if (kind === "person") {
      people++;
      if (!text(p.label)) say("label is a text");
      if (parent === "" && (!plain(p.at) || !vec3(p.at.pos) || set.drawn_by === undefined)) say("a standing person has a place (at) and drawn_by");
      if (parent !== "" && p.at !== undefined) say("a seated person has no place of its own; it sits in its seat");
      if (plain(p.at) && p.at.frame !== undefined) say("a person states no frame");
    } else if (kind === "workstation") {
      if (!text(p.label)) say("label is a text");
      if (!plain(p.at) || !vec3(p.at.pos) || p.at.frame !== undefined) say("a workstation has a place (at) and no frame");
      if (!plain(p.parts) || !Object.keys(p.parts).length) say("a workstation holds at least one asset");
    } else if (kind === "room") {
      if (p.parts !== undefined) say("a room holds no things: its walls stand beside it, and it lists them");
      if (p.at !== undefined && !(plain(p.at) && vec3(p.at.pos) && p.at.frame === undefined)) say("a room's place is at = { pos: [x, y, 0], turn }");
    } else if (kind === "wall") {
      if (p.label !== undefined || p.at !== undefined) say("a wall has no label or place of its own: its rooms place it");
    } else if (kind === "door" || kind === "window") {
      if (!plain(p.at) || !vec3(p.at.pos) || p.at.pos[1] !== 0 || p.at.pos[2] !== 0 || Object.keys(p.at).length !== 1) say("an opening's place is at = { pos: [offset along the wall, 0, 0] }");
      if (kind === "door" && set.sill !== undefined) say("a door has no sill");
    } else if (p.at !== undefined || p.parts !== undefined) say("a " + kind + " has no place and holds no things");
  }
  // none, one or several rooms; each lists walls of the scene, and a wall is listed by at most two rooms
  const listed = new Map<string, number>();
  for (const [id, x] of t.parts) if (x.is === "room" && x.parent === undefined) {
    const p = x.part as Record<string, any>, walls: unknown[] = plain(p.set) && Array.isArray(p.set.walls) ? p.set.walls : [];
    for (const w of walls.map(w => plain(w) ? w.to : w)) {
      if (typeof w !== "string" || kinds.get(w) !== "wall") { out.push(id + ": lists " + String(w) + ", which is no wall of the scene"); continue; }
      listed.set(w, (listed.get(w) ?? 0) + 1);
    }
  }
  for (const [w, n] of listed) if (n > 2) out.push(w + ": a wall is shared by at most two rooms (" + n + " list it)");
  if (people > PEOPLE_MAX) out.push("more than " + PEOPLE_MAX + " people");
  // each connection: its id, the cable it is (by), the cable ways it runs in, and assets at both ends (their ports against
  // the library, later). A cable whose thing was removed waits, as aims and shows do (DESIGN-v6 section 7).
  for (const [w, c] of Object.entries(plain(scene.connections) ? scene.connections : {}) as [string, any][]) {
    if (!CABLING_PATTERNS.connection.test(w)) out.push("connections." + w + ": a connection's id is W and 3 to 5 digits");
    if (!plain(c) || !text(c.by) || (c.via !== undefined && !(Array.isArray(c.via) && c.via.every(v => text(v) && kinds.get(v) === "cable-way")))) out.push("connections." + w + ": by names a cable type, and via the cable ways it runs in");
    for (const side of ["a", "b"] as const) {
      const k = plain(c) && plain(c[side]) ? kinds.get(c[side].part) : undefined;
      if (k !== undefined && k !== "asset") out.push("connections." + w + ": " + side + ": \"" + c[side].part + "\" is a " + k + ", which has no ports");
    }
  }
  return out;
}
/** What is wrong with a room document, as the rules of the form say it; a document that is no scene says why. For the scenes
 *  of packages and saved runs, which are room documents until plan 2b's step 4. */
export function docProblems(doc: SceneDoc): string[] {
  try { return formProblems(JSON.parse(JSON.stringify(toScene(doc).scene))); }
  catch (e) { return [e instanceof Error ? e.message : String(e)]; }
}
