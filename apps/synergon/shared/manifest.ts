// The description file written next to the GLB (<asset>.manifest.json): types shared by the
// generator (writer), the viewer and the tools (readers).
import type { Follows, JointKinematics, JointValue } from "./pose.ts";

export type ParamClass = "measured" | "document" | "photo" | "assumed" | "invented";
export type ParamValue = number | ParamValue[];

export interface ParamRecord {
  key: string;
  value: ParamValue;      // SI: metres, radians
  unit: string;           // m | rad | 1
  given: ParamValue;      // as written in the parameter file
  given_unit: string;
  range?: number;         // SI
  class: ParamClass;
  basis?: string;
  tier: string;
  evidence: string;
  fact?: string | string[]; // the component's fact that states the same size; for a list one name a number, "" for none
  fine?: true;             // says only how finely something is drawn; a light version may replace it
  source: string;         // file name
  replaces?: string;      // file whose record this one replaced
}

export interface Box { min: number[]; max: number[] }

export interface ManifestComponent {
  id: string; kind: "component" | "surface"; group: string | null; parent: string | null; label: string; tags: string[]; assembly: boolean;
  /** Where the component page looks at it from at first, if not from the front right: degrees round the model and up. */
  from?: [number, number];
  /** A lamp: the colour it glows in when switched on (sRGB, #rrggbb). Off, it is as built. Whoever lights it lights this part's own meshes and
   *  never a material another part shares. */
  lit?: string;
  /** A lamp: the word of the signal that switches it on (blue, head, brake, reverse, left, right); whoever drives the thing finds its lamps by it. */
  lamp?: string;
  class: ParamClass | null; class_counts: Record<string, number>; params: string[];
  triangles: number; primitives: number; materials: string[]; bbox: Box | null; origin: number[];
}
export interface ManifestJoint extends JointKinematics {
  id: string; node: string; parent: string; child: string; unit: "m" | "rad";
  kind: "adjustment" | "control"; evidence: "seen" | "inferred" | "assumed"; locked: boolean; signal: string | null;
  /** another joint moves it (shared/pose.ts Follows): it is locked, and takes no value of its own */
  follows?: Follows;
  /** what people call its lower and its upper end ("Shut", "Open"), where the spec says so */
  says?: [string, string];
  /** where the component's own page first shows it and takes the component apart, when that is not where it is stored (neutral): a door
   *  stored shut, shown open */
  shown?: number;
  /** a setting of the whole model (shared/layouts/): offered in steps of `step` metres or degrees, or as named choices with their values */
  setting?: { step?: number; choices?: [string, number][] };
  /** stored node transform (at neutral): translation and quaternion x, y, z, w in the parent frame */
  rest: { t: number[]; q: number[] };
  origin: number[];
}
export interface ManifestDatum {
  id: string; parent: string; label: string; origin: number[]; x_axis: number[]; z_axis: number[];
  /** a component's radius about this datum's z axis: [t, radius] pairs, t along z from the origin (spec `profile`), metres */
  profile?: number[][];
  /** the same by direction: at each height of `profile` the radius in so many directions evenly round the axis, from this datum's
   *  x axis counter-clockwise about z (spec `profile.bins`), metres */
  section?: number[][];
  /** a parameter list [from, to] along z copied beside the profile (spec `profile.hold`), metres */
  hold?: number[];
  /** how far a component stands out along this datum's z at each x: [x, height, y from, y to], counting the part between
   *  `band` [from, to] along y; the y range is where it stands within `edge` of that height (spec `surface`): a contact
   *  surface, metres */
  surface?: number[][];
  band?: number[];
  edge?: number;
  /** a connection point of the product (spec `port`): what it connects, which way, which cables it takes (layer data) */
  port?: ManifestPort;
  view?: ManifestView;
}
/** A place to look from while the machine is driven, along the datum's x with its z up (the spec's `view`). `across`: how wide the picture is, `high`: its height at
 *  least and at most, whatever the shape of the window (both angles, radians; without `across` it is `high`[0] high). `zoom`: the reading of the run by which it is
 *  drawn nearer. `mirror`: shown the other way round, as a mirror shows what is behind. `head`: the eye of somebody inside, whose head turns to the tool and stays
 *  under the roof; it comes first. `look`: a hand can turn it for a moment, as it can a head. */
export interface ManifestView { label: string; across?: number; high?: [number, number]; zoom?: string; mirror?: true; head?: true; look?: true }
/** The name of a view in an address and in a lesson. */
export const viewId = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
/** Where a model can be seen from while it is driven, in the order they are offered: its first view, from outside, which every model has, and then its others. */
export interface View extends ManifestView { id: string; /** the datum; from outside there is none */ node?: string }
export const OUTSIDE = "outside";
export function viewsOf(datums: readonly Pick<ManifestDatum, "id" | "view">[]): View[] {
  const own = datums.flatMap((d) => d.view ? [{ ...d.view, id: viewId(d.view.label), node: d.id }] : []).sort((a, b) => Number(!!b.head) - Number(!!a.head));
  return [...own.slice(0, 1), { id: OUTSIDE, label: "Outside" }, ...own.slice(1)];
}
/** A port: `class` is <system>.<connector> (power.c14, data.rj45, video.hdmi; an open vocabulary), `dir` in | out | both
 *  (IFC SINK | SOURCE | SOURCEANDSINK), `wiring` the cables it takes (cord: equipment cords; fixed: installed cable; both:
 *  one of each, an outlet or a patch-panel port), `count` identical sockets on one datum (addressed D_id#n). `load` (W) and
 *  `rating` (A) are parameter values with their records in `parameters`. */
export interface ManifestPort {
  class: string; dir: "in" | "out" | "both"; wiring?: "cord" | "fixed" | "both"; count?: number;
  load?: number; rating?: number;
}

/** One step of taking the product apart: the part `node` (with all that is under it) leaves along `moves`, straight lines one after
 *  the other, metres in the model's frame, which the parameter `param` states. `with`: the part it hangs on or lies in, which takes it along when that one is moved. */
export interface ManifestWay { node: string; moves: [number, number, number][]; param: string; with?: string }

/** Work that people see and reach (the spec's [work]): `points` of the part `node`, metres in the model's frame, worked on through one of some
 *  openings or standing in the open. The openings ([openings]) stand evenly round the model's own upright axis, the first toward +x: `outer` and `inner` are the wall's faces from the axis,
 *  `low` and `high` the heights of the edges. `stand`: in the open, the front of the body is above the point `at` of a floor or deck, what it
 *  stands `on`, and reaches over the part `over`. `range`: how far the sizes it rests on can be off together. `sight`: the points in sight, as bits, from eyes at the outer face of each opening or above `at`, from the height `from`
 *  up by `step`; parts that come out before this one (the order of [ways]) are not in the way. `stand`: for each such place, how high the model
 *  fills it where somebody stands. `over`: how high what is reached over comes, and how far from the body it ends. `things`: what the points are, as a word. */
export interface ManifestWork {
  id: string; label: string; things: string; node: string; points: [number, number, number][]; range: number;
  opening?: { label: string; node: string; count: number; outer: number; inner: number; width: number; low: number; high: number };
  stand?: { on: string; at: [number, number, number]; over?: { node: string; label: string } };
  sight: { from: number; step: number; through: number[][]; stand: number[]; over?: { height: number; depth: number } };
}

export interface Manifest {
  schema: string; asset: string; title: string;
  conventions: Record<string, string>;
  build: { partial: boolean; only: string[] | null };
  groups: string[];
  components: ManifestComponent[];
  surfaces: ManifestComponent[];
  joints: ManifestJoint[];
  datums: ManifestDatum[];
  motion: Record<string, string[]>;
  /** How it is taken apart, in this order (the spec's [ways]). */
  ways?: ManifestWay[];
  /** Parts the page's cut goes round, left whole (the spec's whole). */
  whole?: string[];
  /** What is done on it that people have to see and reach. */
  work?: ManifestWork[];
  omitted: { id: string; reason: string }[];
  missing: string[];
  not_built: string[];
  materials: Record<string, { color: number[]; metallic: number; roughness: number; note: string }>;
  parameters: Record<string, ParamRecord>;
  parameter_class_counts: Record<string, number>;
  parameters_unused: string[];
  /** Fixed frame of the orthographic views (model frame), from the spec's [stage]; absent: the viewer's default for the first asset. */
  stage?: Box;
  /** The information layer this product belongs to (spec top-level `layer`, e.g. "cabling"): shown only while it is on. */
  layer?: string;
  totals: { triangles: number; vertices: number; primitives: number; nodes: number; meshes: number; materials: number; textures: number; bbox: Box };
  glb: { file: string; bytes: number; sha256: string };
  /** The lighter version for far away (the spec's [light]), from the same build. */
  light?: { file: string; bytes: number; sha256: string; triangles: number; primitives: number; fine: string[] };
}

/** Photo-matched camera (private/evidence/cameras.json): x_cam = R · X_model + t, OpenCV axes, pixels of the upright image. */
export interface PhotoCamera { image?: string; width: number; height: number; fx: number; fy: number; cx: number; cy: number; R: number[][]; t: number[]; note?: string }
export type { JointKinematics, JointValue };
