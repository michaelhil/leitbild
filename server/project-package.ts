// Validate the whole archive before opening its destination folder. A package carries a project's scenes and named versions
// in the form they are stored in (shared/scene-form.ts) and its saved runs, and no component: each scene and named version is
// read on import as a stored scene is (parseRoom), then with the library of the receiving installation (followDoc), which
// takes out what it does not have and says so.
import {
  PACKAGE_FORMAT,
  type ImportLost,
  type NamedVersion,
  type PackedProject,
  type ProjectPackage,
  type ProjectSnapshot,
} from "../shared/project.ts";
import { faults } from "../shared/components/src/index.ts";
import type { RoomCatalog, RoomLighting } from "../shared/room.ts";
import { contentShapeOk } from "../shared/room-content.ts";
import { room, SCENE_FORMAT, type SceneDoc } from "../shared/scene.ts";
import { unwritten, written, type Written } from "../shared/scene-form.ts";
import { formProblems } from "../shared/scene-rules.ts";
import { draftView, parseRoom, validateAsset, validatePeople, validateLighting } from "./room-model.ts";
import { followDoc } from "./scene-today.ts";
import { cleanName, isId } from "./names.ts";

export class ProjectError extends Error {
  constructor(
    public code: string,
    message: string,
    public hint = "Check the project command arguments and retry.",
    public status = 422,
  ) {
    super(message);
  }
}
export const invalid = (message: string) =>
  new ProjectError("invalid_project", message, "Correct the listed item and retry with a complete project package.");
export const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
export function fields(x: unknown, allowed: string[], required = allowed): asserts x is Record<string, unknown> {
  if (!object(x) || Object.keys(x).some((k) => !allowed.includes(k)) || required.some((k) => !Object.hasOwn(x, k)))
    throw invalid("Expected fields " + allowed.join(", ") + ".");
}
export function id(value: unknown) {
  if (!isId(value)) throw invalid("Expected a version-4 UUID.");
  return value;
}
export function name(value: unknown) {
  const n = cleanName(value);
  if (n !== value) throw invalid("Use a trimmed, visible name.");
  return n;
}
export function markdown(value: unknown) {
  if (typeof value !== "string" || Buffer.byteLength(value) > 1024 * 1024 || value.includes("\0"))
    throw invalid("project.md must be Markdown text of at most 1 MiB.");
  return value;
}
function unique<T>(xs: T[], key: (x: T) => string, what: string) {
  if (new Set(xs.map(key)).size !== xs.length) throw invalid("Duplicate " + what + ".");
}
function array(value: unknown, max: number, desc: string): unknown[] {
  if (!Array.isArray(value) || value.length > max) throw invalid("Expected at most " + max + " " + desc + ".");
  return value;
}
const newer = (what: string) => new ProjectError("newer_format", "A scene has fields this installation does not know (" + what + "): it was made by a newer Synergon.", "Update this installation, then try again.");
/** What is told about a scene beside its arrangement (shared/scene-form.ts Beside). "scene" is the copy of the scene's name
 *  a package of the rooms release holds: the same name is not read (the name is arranged.id), another one is refused. */
const TOLD = ["version"], TOLD_OPTIONAL = ["design", "runs", "waiting", "unread", "scene"];
/** A scene or named version of the project file, from the form: its arrangement by the form's own rules, then the room it
 *  gives as packageScene reads it. What waits for a thing that has gone is no fault, as in a stored scene. */
function unpacked(arranged: unknown, told: unknown): SceneDoc {
  const wrong = faults(arranged).filter((f) => f.code !== "no-part"), strange = wrong.filter((f) => f.code === "unknown-key");
  if (strange.length) throw newer(strange.slice(0, 5).map((f) => f.text).join("; "));
  if (wrong.length) throw invalid("A scene is not well formed: " + wrong.slice(0, 3).map((f) => f.text).join("; ") + ".");
  if (object(told)) { const more = Object.keys(told).filter((k) => !TOLD.includes(k) && !TOLD_OPTIONAL.includes(k)); if (more.length) throw newer(more.slice(0, 5).map((k) => JSON.stringify(k.slice(0, 40))).join(", ")); }
  fields(told, [...TOLD, ...TOLD_OPTIONAL], TOLD);
  const copy = (told as { scene?: unknown }).scene, id = (arranged as { id?: unknown }).id;
  if (copy !== undefined && copy !== id) throw invalid("A scene of the package is " + String(id) + " but names itself " + JSON.stringify(copy) + " in told.scene; a scene's name is arranged.id alone.");
  let doc: SceneDoc;
  try { doc = unwritten({ arranged, told } as unknown as Written); } catch { throw invalid("A scene of the package is not well formed."); }
  return packageScene(doc);
}
const SCENE_FIELDS = ["format", "id", "name", "version", "parts"];
/** Optional scene fields this release reads. A field outside both lists comes from a newer release. */
const SCENE_OPTIONAL = ["connections", "lighting", "content", "design"];
/** A scene of parts of the project file, checked without the library: its fields, the form's rules of its tree
 *  (formProblems), its lighting and its screen content. What needs the library is read on import (resolvePackage). */
export function packageScene(x: unknown): SceneDoc {
  // a scene of another form (a flat scene of a release before step 5 has no format word) is refused as that
  if (!object(x) || x.format !== SCENE_FORMAT) throw invalid("Unsupported scene format: a package's scenes are " + SCENE_FORMAT + ".");
  const more = Object.keys(x).filter((k) => !SCENE_FIELDS.includes(k) && !SCENE_OPTIONAL.includes(k));
  if (more.length) throw newer(more.slice(0, 5).map((k) => JSON.stringify(k.slice(0, 40))).join(", "));
  fields(x, [...SCENE_FIELDS, ...SCENE_OPTIONAL], SCENE_FIELDS);
  id(x.id);
  name(x.name);
  if (!Number.isSafeInteger(x.version) || (x.version as number) < 0) throw invalid("Invalid source scene revision.");
  if (!object(x.parts)) throw invalid("A scene's parts are a table.");
  const doc = x as unknown as SceneDoc, problems = formProblems(doc);
  if (problems.length) throw invalid("The scene " + x.name + " is not a well-formed scene of parts: " + problems.slice(0, 3).join("; ") + ".");
  if (x.lighting !== undefined) {
    if (!object(x.lighting)) throw invalid("Invalid scene lighting.");
    try {
      validateLighting(x.lighting as unknown as RoomLighting, room(doc)?.height ?? Infinity, room(doc));
    } catch (e) {
      throw invalid("Invalid scene lighting: " + (e instanceof Error ? e.message : String(e)));
    }
  }
  if (x.content !== undefined && !contentShapeOk(x.content)) throw invalid("Invalid live screen content.");
  if (x.design !== undefined && !object(x.design)) throw invalid("Invalid design decisions.");
  return doc;
}
function snapshot(x: unknown): ProjectSnapshot {
  fields(
    x,
    ["id", "name", "markdown", "scenes", "versions", "assessment"],
    ["id", "name", "markdown", "scenes", "versions"],
  );
  id(x.id);
  name(x.name);
  markdown(x.markdown);
  const scenes = array(x.scenes, 1000, "scenes").map((s) => { fields(s, ["arranged", "told"]); return unpacked(s.arranged, s.told); });
  if (!scenes.length) throw invalid("A project must contain a scene.");
  unique(scenes, (s) => s.id, "scene ID");
  const sceneIds = new Set(scenes.map((s) => s.id));
  const versions = array(x.versions, 10000, "versions").map((v) => {
    fields(v, ["id", "name", "arranged", "told"]);
    const version: NamedVersion = { id: id(v.id), name: name(v.name), scene: unpacked(v.arranged, v.told) };
    if (!sceneIds.has(version.scene.id)) throw invalid("A named version references an unknown scene.");
    return version;
  });
  unique(versions, (v) => v.id, "named version ID");
  return { ...(x as unknown as PackedProject), scenes, versions };
}
/** A project as a package carries it: its scenes and versions as they are stored. */
const packed = (p: ProjectSnapshot): PackedProject => ({ ...p, scenes: p.scenes.map(written), versions: p.versions.map((v) => ({ id: v.id, name: v.name, ...written(v.scene) })) });
/** A project as a package: its scenes and named versions as they are stored, and its saved runs. No component travels. */
export const makePackage = (p: ProjectSnapshot): ProjectPackage => ({ format: PACKAGE_FORMAT, project: packed(p) });
/** A package of another format: one of an earlier Synergon has no reader here. */
function unsupported(format: unknown) {
  const earlier = typeof format === "string" && /^synergon-project\/[12]$/.test(format);
  return new ProjectError(
    "unsupported_format",
    earlier
      ? "This package was made by an earlier Synergon (" + format + "). This installation reads " + PACKAGE_FORMAT + " only. Export it again from a current installation."
      : "This is not a project package this installation reads (format " + (typeof format === "string" ? JSON.stringify(format.slice(0, 60)) : "missing") + "). This installation reads " + PACKAGE_FORMAT + " only.",
    "Export the project again from a current installation.",
  );
}
export function inspectPackage(raw: unknown): ProjectSnapshot {
  if (!object(raw) || raw.format !== PACKAGE_FORMAT) throw unsupported(object(raw) ? raw.format : undefined);
  fields(raw, ["format", "project"]);
  return snapshot(raw.project);
}
/** A scene or named version of a package read as a stored scene is (parseRoom: the form, the room's shape, the lighting), then
 *  with the library of today (followDoc): what it does not have goes and is said. What is left must keep the room's rules: its
 *  assets' poses, its people's seats and their eyes on its view. */
function atTheDoor(doc: SceneDoc, catalog: RoomCatalog): { doc: SceneDoc; lost: string[] } {
  const what = "The scene " + JSON.stringify(doc.name) + " (revision " + doc.version + ")";
  try {
    parseRoom(JSON.stringify({ ...written(doc), history: [], historyStart: doc.version }));
  } catch (e) {
    throw invalid(what + " cannot be read: " + (e instanceof Error ? e.message : String(e)));
  }
  const today = followDoc(doc, catalog), v = draftView(today.doc, catalog);
  try {
    for (const item of v.assets) validateAsset(v, catalog, item);
    validatePeople(v, catalog);
    for (const p of v.people) {
      const host = p.seat !== undefined ? v.byId.get(p.seat)! : null;
      const eye = host && p.sit ? catalog.chairEye?.(host, p.sit.release, p.state, {}) : host ? catalog.eye?.(host, p.state) : catalog.standEye?.(p.stand!, p.state, {});
      if (!eye || !eye.every(Number.isFinite)) throw invalid("The saved person " + p.id + " must resolve to a finite eye.");
    }
  } catch (e) {
    if (e instanceof ProjectError) throw e;
    throw invalid(what + " breaks a rule of the room: " + (e instanceof Error ? e.message : String(e)));
  }
  return today;
}
/** A package's project as this installation reads it: each scene and named version with the library of today, and what each
 *  lost (a line per thing that went: the rule of a stored scene, server/scene-today.ts); `went`: the scenes' own, by portable
 *  id. Throws when one cannot be read. */
export function resolvePackage(project: ProjectSnapshot, catalog: RoomCatalog): { project: ProjectSnapshot; lost: ImportLost[]; went: Map<string, string[]> } {
  const lost: ImportLost[] = [], went = new Map<string, string[]>();
  const scenes = project.scenes.map((s) => {
    const r = atTheDoor(s, catalog);
    if (r.lost.length) { lost.push({ scene: s.name, what: r.lost }); went.set(s.id, r.lost); }
    return r.doc;
  });
  const versions = project.versions.map((v) => {
    const r = atTheDoor(v.scene, catalog);
    if (r.lost.length) lost.push({ scene: v.scene.name, version: v.name, what: r.lost });
    return { ...v, scene: r.doc };
  });
  return { project: { ...project, scenes, versions }, lost, went };
}
