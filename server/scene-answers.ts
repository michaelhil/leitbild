// What Synergon answers when a scene is checked (shared/components/src/scene.ts, faults): which components there are, what
// each offers, and the words Synergon adds to them. What a component offers is written in its component.toml; a build's
// joints come from its model.
import { copyFileSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { joined, offer, offers, refs, type Answers, type Names, type Offer, type Offered, type Release, type Settings } from "../shared/components/src/index.ts";
import { COMMON, read } from "../shared/components/src/reader.ts";
import { body } from "../shared/components/src/sections.ts";
import { aimsProblem } from "../shared/scene-rules.ts";
import { aimsOf } from "../shared/person-aims.ts";
import { CABLING_LIMITS, CABLING_PATTERNS } from "../shared/room-cabling.ts";
import { outlineProblem } from "../shared/room-shape.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { plain } from "../shared/scene.ts";

let library: ReturnType<typeof read> | undefined;
/** A scene that plays on a screen of this one. It becomes a scene standing in a scene when both programs share their scenes. */
const ANOTHER_SCENE: Record<string, Offered> = { app: { holds: "text" }, item: { holds: "text" } };
/** The words Synergon adds to every component with a model: its lamp, what its screens show, and its edition. */
const ADDED = { light: { holds: "table" }, shows: { holds: "table", by: "view" } } as const;

/** Puts the components without a model (room, wall, person \u2026) and the units they are read in beside a bundled server, in
 *  `server`, its folder: a bundle reads them from its own folder (shared/components/src/reader.ts, COMMON), and every scene is
 *  read with them (scene-today.ts). */
export function placeCommon(server: string): void {
  cpSync(COMMON, join(server, "common"), { recursive: true });
  copyFileSync(join(dirname(COMMON), "units.toml"), join(server, "units.toml"));
}
/** What a component without a model here offers: room, wall, person \u2026 */
function drawn(is: string): Record<string, Offered> | undefined {
  if (is === "another-scene") return ANOTHER_SCENE;
  library ??= read([COMMON]);
  const c = library.comps.get(is);
  return c && offers(library, c, body(library, is).frames).settings;
}
/** What is wrong with a thing's settings taken together, in the words the room's own rules use. */
function whole(is: string, x: Settings): string | undefined {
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
    if (!CABLING_PATTERNS.way.test(v.way ?? "")) return "way is a lower-case word (tray, trunking, duct, \u2026)";
    if (!(v.points?.length >= 2 && v.points.length <= CABLING_LIMITS.points)) return "has 2 to " + CABLING_LIMITS.points + " points";
    if (!(v.section?.[0] > 0 && v.section[1] > 0)) return "section is [width, height] in metres";
    return v.carries?.length && v.carries.length <= CABLING_LIMITS.carries && v.carries.every((c: string) => CABLING_PATTERNS.system.test(c)) ? undefined : "carries lists the kinds of cable it carries";
  }
  return undefined;
}

/** What a release's own type offers: its frozen frames and ports (component library step 4's release record). */
export function releaseOffer(r: Release): Offer {
  const types = plain(r.component) && Array.isArray(r.component.types) ? r.component.types : [];
  const own = types.find((t: unknown) => plain(t) && t.id === r.type), more = plain(own) && plain(own.more) ? own.more : {};
  return offer({ frames: plain(more.frames) ? more.frames : {}, ports: plain(more.ports) ? more.ports : {} });
}

const KINDS = ["type", "property", "frame", "port"] as const;
/** What the library answers: every component as this installation has it (what it ships, then what a project brought), all
 *  its editions together. */
export function answers({ releases, editions }: Pick<RoomCatalog, "releases" | "editions">): Answers {
  const of = (is: string) => releases.filter((r) => r.asset === is && !r.retained), known = new Map<string, Record<string, Offered> | undefined>();
  const shipped = (is: string) => of(is).flatMap((r) => editions.of(r.id) ?? []);
  const settings = (is: string) => {
    if (known.has(is)) return known.get(is);
    const own = of(is); let all = own.length ? undefined : drawn(is);
    if (own.length) {
      // a joint locked because its range is only assumed can still be set, on purpose (pose.set, allowAssumed)
      const joints: Record<string, Offered> = {};
      for (const r of own) for (const j of r.joints) if (!j.locked || j.assumed) joints[j.id] = { ...(j.label && { label: j.label }), ...(j.type === "ball" ? { count: 3, each: (j.neutral as number[]).map((n) => [n + j.lower, n + j.upper] as const) } : { allowed: [j.lower, j.upper] }) };
      const { settings, findings } = joined({ [is]: joints, Synergon: { ...ADDED, edition: { values: own.map((r) => r.version) } } });
      if (findings.length) throw new Error(findings.map((f) => f.text).join("; "));
      all = settings;
    }
    known.set(is, all); return all;
  };
  return {
    settings, whole, offer: (is) => { const r = shipped(is)[0]; return r ? releaseOffer(r) : !of(is).length && settings(is) ? { frames: {}, ports: {} } : undefined; },
    views: (is) => { const own = of(is); return own.length ? own.flatMap((r) => r.members.map((m) => m.id)) : undefined; },
    names: (is) => {
      // asked by an earlier name: the release whose type was called so (RoomEditions.current)
      const now = shipped(is), all = now.length ? now : [editions.current(is + "@1") ?? []].flat(); if (!all.length) return undefined;
      return Object.fromEntries(KINDS.map((k) => { const t: Record<string, string[]> = {}; for (const r of all) for (const [n, was] of Object.entries(r.names[k])) t[n] = [...new Set([...t[n] ?? [], ...was])]; return [k, t]; })) as Names;
    },
    tells: () => [], condition: (name) => name === "light" ? undefined : "nothing in Synergon knows this condition", rules: () => "Synergon has no plugins yet",
  };
}
