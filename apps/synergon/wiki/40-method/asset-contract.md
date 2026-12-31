---
title: The asset contract
tldr: What an asset must satisfy - units, axes, names, parameter records, spec, component modules, materials, GLB, description file, posing and budgets for the rig; and, in section 14, for a character asset (the manikin) - axes, joint names, skins, shape files, compression, budgets and credits.
status: living
updated: 2026-12-24
tags: [contract, format, glb, manifest, parameters]
---

# The asset contract

## TL;DR

- An asset is **source** (`params/*.toml`, `spec/rig.toml`, `src/*.ts`) and **compiled output** (`<asset>.glb` + `<asset>.manifest.json`). Only the source is edited.
- Metres and radians; right-handed; **Z up, X forward, Y to the user's left**; the origin is a named place of the asset, stated in its spec. The GLB's root node converts to glTF's Y-up once.
- Names follow `^(C|J|D|S)_[a-z0-9]+(_([a-z0-9]+|[LR]))*$` and are stable identifiers.
- One definition of joint posing: `shared/pose.ts`. Consumers either import it or reproduce `rest · motion(neutral)⁻¹ · motion(value)`.
- Schema identifiers are `synergon-manifest/1` and `synergon-glb/1`. Items marked **provisional** may change before version 2.
- Sections 1 to 13 hold for every asset, whether its sizes come from photographs or from published documents; what only an asset measured from photographs needs says **(photographs)**. A **character asset** (the manikin, `assets/manikin/`) follows section 14 instead: glTF's Y-up, game joint names, skins and morphs, committed compressed binaries with checksums.

This is the only set of asset rules; tools and both skills that make assets bind to it. It describes the code as it is. Examples and
counts are those of Rig B, the first asset, unless another is named. How to go about it: the skill `making-components` for a machine known from
published documents, `modeling-3d-assets-from-references` for an object known from photographs or measurements
([skills](../80-reference/skills-and-agents.md)). Terms are in the [glossary](../00-overview/glossary.md).

## 1. Files of an asset

```
assets/<asset>/
  component.toml             roles; the first is the kind it is placed as (see below)
  params/devices.toml        optional; purchased parts (maker's data)
  params/<group>.toml        one file per group named in the spec; all must exist
  params/measured.toml       optional; real measurements; read last (photographs)
  params/light.toml          optional; other numbers for the light version (section 12)
  spec/rig.toml              tree, mounts, joints, datums, expected motion, left/right table
  src/<group>.ts             one module per group
  src/lib/<group>-*.ts       optional helpers of a group
  textures/<file>            optional; the swatches that its own materials name with `texture` (section 5, `[materials]`)
  releases/<version>/params  optional; the parameters, and beside them in spec/ the spec, of an edition kept apart (Editions, below)
  build/<asset>.glb          compiled; not committed
  build/<asset>.manifest.json
  build/lifted/<asset>/*.toml  the lifted view for the component library (below); not committed
```

`component.toml` is the asset's entry in the shared component library (the
writer's guide is `../../packages/components/GUIDE.md`, at the root of the house). It holds the asset's roles, for example `roles = ["display", "wall-mounted"]`,
and sometimes a `[carried.synergon]` table. Synergon's general code finds an asset by its roles alone and never by its
name; only the editions table in `server/room-library.ts` names assets, and a test fails on a name anywhere else in the
server, shared or viewer code. A furnished room's fixed instance ids that are spelled like an asset are the one other
constant it exempts (`INSTANCE_IDS` in `server/room-model.ts`). The tools are outside the test; `tools/dist.ts` takes the
release's asset view by role (the first station), `tools/serve.ts` still defaults to Rig B.
- The first role is the kind the asset is placed as (`station`, `desk`, `display`, `equipment`, `furniture`: `KINDS` in
  `shared/room.ts`); `wall-mounted` or `freestanding`, at most one, gives a display its variant.
- `station`: a seat with its own binding, the rig binding; its editions carry the person packages. A person can be
  seated in one whose build has what that binding reads (`rigMissing` in `viewer/src/person/rig-binding.ts`); one that
  misses any of it is not a seat.
- `seat`: a plain seat. A person is seated in it with the chair binding and drawn by the person packages of a station of
  the library, when its build has what that binding reads (`chairMissing`: its six points, the cushion's compression
  record and the cushion surface). A station does not also state `seat`; `bun run check` refuses the two together.
- `operator`, `supervisor` (desks), `tiled` (a display), `rack`, `power-distribution` and `floor-outlet` (equipment)
  say what a thing serves as where the demo rooms are furnished by role; a chair stands at an asset whose role is `desk`.
- `road-vehicle`: a vehicle of the road, which the street engine drives (`../../packages/street`); the Norway page offers a
  visitor every asset that states it to drive (`choices` in `worlds/norway/vehicle.ts`).
- `[carried.synergon]` holds what Synergon reads of the asset beside its roles: `display-centre`, the member a reading of
  its display is bound to (the assessment); `located-by`, the parameter records that locate the seated eye and each
  screen (the viewing check); `in-a-scene`, the parts tagged `surroundings` that a scene shows all the same; and `carries`, the asset of the boxes a ship has on deck: a page that shows the ship draws
  those in place of the plain ones of its own model (`packages/place/cargo.ts`); and `group`, its heading in the list of components, for an asset only Synergon has. They travel to the public server with the roles, in one table keyed by asset
  (`server/room-roles.json`).

Every role is listed in `assets/library.toml`. No `is` yet: Synergon reads only the asset's own roles.
`bun run check` holds these rules (C-121). The build does not read the file, so a build is byte-identical with or
without it. An edition whose asset states no roles is not opened. A shipped asset's `component.toml` is never deleted
and its first role never changed: its kept builds, and the scenes pinned to them, take the asset's current roles.

**The lifted view.** Every build also writes the asset as the library sees it, beside the GLB (`generator/lift.ts`, one
adapter for every asset). `build/lifted/<asset>/<file>.toml`, one per parameter file, holds every record as written:
value, unit, range, class and evidence; a record that replaces one of an earlier file says `replaces`, which is the load
order; `tier` and `basis`, which the library does not read, travel in `[carried.synergon]`. `build/lifted/<asset>/build.toml`
holds every node as a frame with its position and turn as built, each joint's position as a property (the neutral as its
value, the limits as `allowed`; a ball joint's roll, pitch and yaw as three properties `<joint>.roll`, `.pitch`, `.yaw`,
each allowed neutral + lower to neutral + upper), the ports (`values` names the parameter records of load and rating;
wiring carried) and the GLB's file name with its checksum. A joint property's class is the weakest class of the parameter
records its neutral and limits read, or `assumed` when it reads none; never `computed`. A joint whose evidence is
`assumed` (no photo shows the movement) says `assumed = true` on its frame's joint: locked as well, the package still offers
it, so a scene may set it on purpose (a command with `allowAssumed`); every other locked joint is not offered. **Frames are stored at the
neutral pose**: a joint moved to a value v sets its frame to stored · motion(neutral)⁻¹ · motion(v), as `poseFromRest`
does (`shared/pose.ts`). For a prismatic joint (a slide along its axis) and a revolute one (a turn about its axis) that
is motion(v − neutral). For a ball joint, v = [roll, pitch, yaw] and motion(v) = Rz(yaw) · Ry(pitch) · Rx(roll): roll
about x first, then pitch about y, then yaw about z, the fixed axes of the frame it is mounted in. That is not
motion(v − neutral) unless the neutral is zero; a kit test poses every ball joint off neutral both ways.
The [component page](../50-implementation/component-page.md) shows every number with its unit, limits, source and file;
`bun ../../packages/components/cli.ts show <asset> --lib assets --lib assets/<asset>/build/lifted` prints the same as text. The parameter
files stay the authority. `bun run check` reads the view with `component.toml` (roots `assets/` and `build/lifted/`) and
fails on any error, on a node of the manifest that is no frame, and on an asset that no edition builds (C-122); `generator/lift.test.ts`
compares every edition's view with its build field by field. The one unit the loader knows and the library's table does not
(`ratio`) is listed in `assets/library.toml`.

`build`, `check`, `render`, `tools/serve.ts` and `tools/clearance.ts` take `--asset <id>`; without it they mean `rig-b`.

**Editions.** The library serves an asset as one or more editions: the rows `{ asset, version }` of the `editions` table in
`server/room-library.ts`, with versions "1", "2" and so on. An edition is built from `assets/<asset>/releases/<version>/params`
and `releases/<version>/spec` where those folders exist, each by itself, and otherwise from the asset's own `params/` and
`spec/` (`editionSources`). `src/` is always the asset's own: one code draws every edition. On 24 December 2026 four editions
are kept so: edition 2 of the freestanding display and of the sit-stand desk (parameters only), editions 2 and 3 of the wall
display (parameters and spec). A scene names an edition by its release id: the asset's id for version 1, `<asset>@<version>`
after it (`releaseId` in `shared/room.ts`). The component page shows the last edition the table lists for an asset.
`bun run build --asset <id>` and the tools read the asset's own `params/` and `spec/`, and the check refuses an asset that no
edition builds from them (C-122). `component.toml` is one file for all editions of an asset.

**A component of the shared library** that has a model of its own (its facts are in `../../packages/components/src/common/<id>`, at the root of the house) has an asset of the same id. Their names tie them
together, with hyphens there and underscores here: the root is `C_<id>`, the part `spool-piece` is `C_spool_piece`, the connection
`seal-injection` is `D_seal_injection`. Two parts that would be one node are refused.

## 2. Units, axes, origin

| Item | Rule |
|---|---|
| Units | metres, radians everywhere after loading. Parameter files may be written in `m`, `mm`, `cm`, `in`, `rad`, `deg`, or the unitless `1`, `ratio`, `count`, and a port's load and rating in `W` and `A`; the loader converts once |
| Handedness and axes | right-handed; Z up; X forward, from the user toward what they face; Y to the user's left. A machine nobody sits at says what X points along |
| Origin | a named place of the fixed structure that a person could find with a tape. The spec's `frame` states it in a sentence, which goes into the description file. Rig B: the centre of the deck's top surface (the room floor is at `D_floor`); the coolant pump: on the shaft axis at the lower end of the suction nozzle |
| Left and right | always the **user's** left and right |
| Rotations | `rpy` = roll about X, pitch about Y, yaw about Z, composed as `Rz(yaw)·Ry(pitch)·Rx(roll)`; quaternions are written x, y, z, w |
| Component meshes | authored in the component's own frame (the node origin). A moving part's node origin lies on its physical axis of motion |
| glTF | glTF is Y-up. The root node carries the only conversion, rotation quaternion (−0.7071, 0, 0, 0.7071): `x_gltf = x, y_gltf = z, z_gltf = −y`. Every node below the root is in the model frame |

Note for consumers: some engines mirror glTF files on import to fit a left-handed world. The model
is right-handed; check left and right after import (the emergency stop is on the operator's right).

## 3. Names

```
^(C|J|D|S)_[a-z0-9]+(_([a-z0-9]+|[LR]))*$
```

| Prefix | Kind | Carries a mesh |
|---|---|---|
| `C_` | component, or assembly (a component node without a mesh) | components yes, assemblies no |
| `J_` | joint frame | no |
| `D_` | reference frame (datum) | no |
| `S_` | functional surface: the lit area of a screen | yes, with texture coordinates |

- `_L` / `_R` mark the side and may be followed by an index or word: `C_pod_button_L_1`, `J_joy_L_roll`.
- Lower-case letters, digits and underscores only (some importers alter anything else).
- A name is a stable identifier: unique in the asset, equal to `extras.id` in the GLB, never reused
  for something else. Retire a name, do not recycle it.
- The component passed to a module learns its side from the name: `L` if it matches `_L(_|$)`, `R`
  if `_R(_|$)`, otherwise none.

## 4. Parameter records

One record per independent number or list.

```toml
[seat.back_top_z]            # key = <table>.<name>; inline form is equally valid
value = 1.28                 # finite number, or a (nested) list of numbers
unit = "m"                   # m | mm | cm | in | rad | deg | 1 | ratio | count | W | A
range = 0.03                 # optional; ± in the same unit; non-negative
class = "photo"              # measured | document | photo | assumed | invented
basis = "by_eye"             # optional; user | by_eye | cross_instance | symmetry | convention | standard_default
tier = "critical"            # critical | layout | cosmetic
evidence = "One photo ray on the symmetry plane …"   # or "[2] page 41: …"
label = "Height of the back" # optional; the plain name the component page lists the record under; without one the page does not list it
fact = "height"              # optional; the fact of the component (component.toml) that states the same size
fine = true                  # optional; the number says only how finely something is drawn (facets, steps), never a size or a place
```

| Rule | Effect |
|---|---|
| `value`, `unit`, `class`, `tier`, `evidence` missing or empty | build stops; every bad record is listed |
| value not numeric, unknown unit, unknown class or tier, negative range | build stops |
| a bare value instead of a record; a table mixing record fields with sub-tables | build stops |
| `fact` that is no name; for a list, not one name for each number (`""` for none: `fact = ["", "height"]`) | build stops |
| `assumed` without `basis`; basis not in the list; unknown field | warning |
| a `.toml` file in `params/` that is neither `devices`, a group, `measured` nor `light` | warning, file ignored |
| a group file missing | build stops |
| **Load order** | `devices.toml`, the group files in the order of the spec's `groups`, `measured.toml`. A later record with the same key replaces the earlier one; the manifest notes `replaces` |
| `fact` | a size that the component states and the model is drawn with stands in both files; a kit test (`generator/component-cards.test.ts`) fails when the numbers or their units differ. Class and evidence may differ |
| `fine = true` | the light version (section 12) may give this record another number in `params/light.toml`; a record without it is a size or a place, and the build refuses it there. A record that says both how big and how fine is split in two |
| Key prefixes | free: a group file may define keys under any table name (`touchscreen.*` in `pods.toml`) |
| Lists | a list is converted element by element; shape lists should be proportions or coordinates in a stated frame |

- **Class** says how the value is known, strongest first: `measured` (on this object, by a person), `document` (taken over from a published
  data sheet or drawing), `photo` (calculated from photographs), `assumed` (a stated basis, no calculation from the object), `invented` (a plain guess, or a device of the
  model such as a number of segments). A size scaled from a published drawing of another size is `assumed`, basis `cross_instance`, with source and factor in
  the evidence.
- **Range** claims to hold the truth nine times in ten. The loader asks it of no class: it is optional on every record. A size
  that was measured, read in a document or calculated from photographs should state one; some do not. A value that is assumed,
  set by eye included, may carry one, and many do: it is then the builder's estimate of how far off the value can be, not a
  measured spread. An invented value (a device of the model) needs none. Only the manikin's run-time records (section 14) must
  each have one (`shared/runtime-params.ts`).
- **What reads a range.** See and reach: the build takes every record that a place of work reads as far off as its range says
  and puts the effects together as independent errors (the `range` of a `work` entry, `generator/assemble.ts`); a record
  without a range counts as exact there. What lies nearer to a limit than that is "too close to call" (`shared/reach.ts`,
  `viewer/src/component-reach.ts`). The viewing check: it names the records that locate the eye and a screen with their
  ranges, and says "no stated range" when one of them has none or is invented (`server/assess.ts`). The component page shows
  "Give or take" beside a value, and the lifted view carries the range to the library.
- **Tier:** `critical` feeds an assessment, a size the body touches or a stated fact; `layout` places parts; `cosmetic` only affects looks.
- **Evidence** names the source, the assumption made and what it rests on. Sources that disagree stand in the same text.
- **(photographs)** The evidence of a `photo` value begins with the method: two-view, one ray on a measured plane, one ray on an assumed plane, model
  fit. A real measurement arrives as a record in `measured.toml`, with who and when. A figure somebody stated that the model does not follow
  stays as a record of its own (`<name>_user`, basis `user`); the check lists it as read by nothing, a warning.

How values, ranges and classes are chosen: [Filling gaps](filling-gaps.md).

## 5. The spec (`spec/rig.toml`)

```toml
asset = "rig-b"
title = "Rig B"
frame = "Metres, right-handed, Z up, X forward (from the operator toward the main display), Y to the operator's left. The origin is …"    # expected of every asset, and every spec has one; without it the description file carries a default sentence, which describes Rig B's frame
groups = ["platform", "seat", "pods", "stand", "pedals"]
# layer = "cabling"     # optional: an information layer's equipment (shown only while that layer is on; its kind is its first role)
# whole = ["C_injector"]  # optional: parts the component page's cut goes round, left whole, as a drawing leaves a shaft (one leaning out of the plane is still seen)

[nodes.C_stand_shelf]
parent = "C_stand"                       # exactly one node has no parent: the root
group = "stand"                          # required for every C_ node below the root
label = "Stand shelf"
pos = ["<expr>", "<expr>", "<expr>"]     # pose in the parent, or in the node's last joint frame
rpy = ["0", "stand.shelf_tilt", "0"]
joints = ["J_a", "J_b"]                  # joint frames between parent and node, outermost first
assembly = true                          # the node has no mesh of its own
tags = ["structure"]
from = [-155, 40]                        # optional: the side the component page first shows this part from, degrees round from x towards y, and up
# on a D_ node only: the radius of a component about the datum's z axis, written into the description file
profile = { of = "C_joy_lever_L", span = "pods.grip_profile_span", step = "pods.grip_profile_step", hold = "pods.grip_hold_span", bins = "pods.grip_profile_bins" }
# on a D_ node only: a port (connection point) of the product, for information layers such as cabling: class
# <system>.<connector>, dir in | out | both, wiring cord | fixed | both, count (identical sockets, D_id#n), and load (W) or
# rating (A) as parameter keys; the datum's z axis points where the cable leaves. Written into the description file.
port = { class = "power.c14", dir = "in", wiring = "cord", load = "ports.power_w" }

[joints.J_mon_tilt]
type = "revolute"                        # revolute | prismatic | ball
axis = [0, 1, 0]                         # in the joint frame; not used for ball
pos = ["<expr>", "<expr>", "<expr>"]     # mount frame of the joint in its parent (or previous joint)
rpy = ["0", "0", "0"]
lower = "-stand.monitor_tilt_range"
upper = "stand.monitor_tilt_range"
neutral = "stand.monitor_tilt"           # ball: a list [roll, pitch, yaw]
kind = "adjustment"                      # adjustment | control
evidence = "inferred"                    # seen | inferred | assumed
locked = false
signal = "joy_L.x"                       # required when kind = "control"
# optional: another joint moves this one, by [that joint's value, its own] pairs, the first rising, with straight lines between them
# follows = { joint = "J_truck", points = [["0", "shutter.travel"], ["truck.travel - 0.02", "shutter.travel"], ["truck.travel", "0"]] }
# optional: where the component's own page first shows it, and takes the component apart, when that is not where it is stored
# shown = "rear_door.open[0]"

[motion]
J_mon_tilt = ["C_stand_monitor", "S_mon_screen"]     # * is a wildcard

[symmetry]
single = ["C_pod_estop_R"]               # ids that exist on one side only
free = ["C_stand_column_L"]              # pairs (by left id) whose positions are not mirrored

[ways]                                   # optional: how the product is taken apart, in this order
C_cover = { moves = "ways.cover" }       # a parameter: straight moves [x, y, z] one after the other, in the model's frame
C_rotor = { moves = "ways.rotor", with = "C_cover" }   # hangs on the cover, which takes it along
```

**Optional tables.**

| Table | Holds |
|---|---|
| `[materials]` | this asset's own materials: `name = { color = "#rrggbb", metallic, roughness, note, emissive, texture, tile, gain, screen, opacity }`, all but the colour optional; `opacity`, above 0 and below 1, makes it clear; a name of the shared palette is refused (section 7) |
| `[stage]` | `min` and `max`, the fixed frame of the orthographic pictures, so that pictures of two builds can be laid over one another |
| `[budget]` | `triangles`, `primitives`, `bytes`, where the limits differ from section 12; a new asset keeps the defaults. `equal_once = true` stores equal meshes once (section 8): for a new asset, or with the next change of shape of a released one, whose file it changes, so that saved scenes follow to the new build and lose their undo history |
| `[light]` | a light version for far away (section 12): `groups`, the groups it builds; `materials`, materials put in place of others (`{ glass_clear = "glass_dark" }`); `triangles`, the most it may have, kept at its real count |
| `[clearance]` | `min`, the smallest gap in metres where a joint stops, and `watch`, pairs of parts; between its limits a joint must not touch anything, and what comes nearer than `min` there is told. The check sweeps each joint from limit to limit in steps, joints at their limits together, and two joints that lead a linkage at every combination of their steps (`tools/clearance.ts`). A screen, not a proof: its report says what it cannot see |

**Joints.** `evidence` says whether the motion exists at all, apart from its range: `seen` (a fastener, an axle, two positions; for a published
machine its document), `inferred` (from what carries what), `assumed` (things of this sort move so). `locked` marks a motion the asset does not vouch
for: a script needs `force`, a viewer offers it labelled "assumed range" with a way back. A mechanism with more links than its output needs is modelled by the
motion it makes: drive the visible links from the same joint, or lock it; no child may leave its carrier. A part that another one moves through a
mechanism (a shutter that a truck pushes up, a shaft that turns twice as far as its blades) has a joint of its own with `follows`: it is locked, takes no
value of its own, and stands wherever the joint it names takes it, in every picture and every distance (`shared/pose.ts` `withFollowers`).
A follower may lead another; a circle is refused.
The stored pose is what a scene gets when it moves nothing, so a door is stored shut. Where the component's own page should first show it
otherwise (doors open, to show what is behind them), the joint says `shown`, within its limits and not on a ball joint or a follower: the
page, its gallery picture and the checks of the ways out (`[ways]`) and of its jobs, and what a person at work sees and reaches (`[work]`), use it; scenes and everything else use the stored pose.

`says = ["Shut", "Open"]`: what a joint's lower and upper end are called on the page; without it a few words are guessed from the joint's name.

**Linkages: `[loops.<name>]`.** Where rods and levers close a ring (a loader's boom, crank and bucket), nobody can write the followers' tables by hand. The spec
says `leaders` (one or two joints somebody sets), `moves` (the joints that give way, each `locked` and without `follows`; its `neutral` is only where the search
starts) and `pins` (pairs of datums that stay together). The build solves it and writes the followers' tables (`generator/loops.ts`); it stops when a pin is more than
1 mm off anywhere. A moved joint that states `lower` and `upper` has stops: with one leader the build names the limits the leader must state, with two the second leader
is held where the moved part stands on its stop.

**Reference frames** (`D_`) are children of the body they are fixed to and are placed by expressions, never by eye. The label says in words what
the frame is; one that stands in for a standard's reference point without the standard's procedure says "estimated". Where a carrier adjusts, give a
fixed frame and a live one, and say which is which. A connection of a machine has its z axis pointing out.

**Places to look from** (`view` on a `D_` node, along its x with its z up) are what the driven machine offers beside the view from outside, which every model has:

```toml
D_camera = { parent = "C_camera_head", pos = [...], label = "...", view = { label = "Camera", across = "camera.view", zoom = "zoom" } }
```

`across` is how wide the picture is, `high` how high (one angle, or the least and the most); at least one of them, as expressions, so that the numbers stand in `params/`.
`zoom` names the reading of the run by which the picture is drawn nearer. `mirror`: shown the other way round, as a mirror does. `head`: the eye of somebody inside, whose
head turns to the tool. `look`: a hand can turn it for a moment. The first view of the spec is the one the page opens with; links and lessons call each by its label.

**Loads.** What a driven machine can carry is a part tagged `load` and named `C_load_<id>`, the id as in the run's setting `load`. Its origin is the point that meets `D_load` on
the machine: the middle of its underside where it stands, of its upper side where it hangs. A load that stands beside the machine on the card is also tagged `surroundings`:
it does not count in the machine's size. While the machine is driven, the load is on the machine or lies where the run says.

**Ways out** (`[ways]`): the component page's "Take apart" plays them, and the check takes the product apart in their order
(`tools/ways.ts`): every part, with all that is under its node and all that hangs on it, is moved along its way against everything
else, what was laid down before it too. Any meeting fails the check. The product is also cut open, so its solids must be closed and no part
may run into another by more than 0.5 mm (`tools/solids.ts`; it does not see an overlap inside one part). `bun tools/ways.ts --asset <id>` says what meets what, after how many
metres and where. For a component of the shared library a test also holds the order against its facts: "must be off first", and
whether a part can be taken out at all. The check sees the product only: no person, crane or sling.

**Openings and work** (`[openings]`, `[work]`): what is worked on, through an opening of the product or in the open, so that the component page can say who
sees and reaches it ([see and reach](../50-implementation/component-page.md#see-and-reach)).

```toml
[openings.stand]                         # equal openings in a round wall, the first at +X; sizes are expressions
node = "C_stand"
label = "openings of the stand"
count = "stand.openings[0]"
outer = "stand.diameter / 2"             # radius of the wall outside, and inside
inner = "stand.diameter / 2 - stand.wall"
width = "stand.openings[1]"
low = "stand.openings[3]"                # height of the lower and the upper edge
high = "stand.openings[3] + stand.openings[2]"
[work.cover_bolts]                       # points on a circle around the same axis
node = "C_cover"                         # parts that come out before this one ([ways]) are not in the way
label = "Bolts of the cover"
things = "bolts"                         # what the points are, in a word
through = "stand"
count = "cover.bolts[0]"
radius = "cover.bolts[3]"
height = "cover.top"
[work.rear_posts]                        # in the open: `stand` and `on` instead of `through`
node = "C_rear_row"
label = "Posts of the rear row"
things = "posts"
points = [["rack.rear_x", "-cell.pitch", "cell.top"], ["rack.rear_x", "cell.pitch", "cell.top"]]
stand = ["rack.front_x - 0.1", "0", "rack.floor"]  # under the front of the body, at the height of the floor or deck
on = "floor"                             # what that is, in a word
over = "C_front_row"                     # only where something has to be reached over: a part in front of the points
```

The points are a list of places `[x, y, z]` or `count`, `radius` and `height` of a circle, whichever way the person stands; at most 31. In the
open the person faces the middle of them. The size of the part in `over` is measured from the model and not stated.

The build refuses a name that is not there, a piece of work with both `through` and `stand` or neither, and a place to stand right under the points. The
check holds all of it against the built model: each edge of an opening where the spec has it, within 15 mm; each point on its part; in the
open, room to stand, and every point behind or above what is reached over.

**Expressions** (`pos`, `rpy`, `lower`, `upper`, `neutral`): arithmetic over parameter keys in SI
units. Operators `+ - * /`, parentheses, unary minus; functions `sin cos tan asin acos atan atan2
sqrt abs min max`; the constant `pi`; list indexing `pods.button_xy_L[2][0]`. The result must be
finite. To move a part, change the parameter, not the spec.

**Validation at load** (build stops otherwise): exactly one root; node names match the pattern and
start with `C_`, `D_` or `S_`; joint names start with `J_`; parents exist and are listed **before**
their children; no parent loops; `pos` and `rpy` have three entries; every joint is defined, used
by exactly one node, has a valid type, kind, evidence and a boolean `locked`, an axis of three
numbers unless it is a ball, a `signal` if it is a control, and an entry in `[motion]`; `[motion]`
lists only joints. When the build evaluates the expressions it also requires `lower ≤ upper` and,
except for ball joints, `lower ≤ neutral ≤ upper`.

## 5a. A part that is there only in some states (`seen`)

Joints are rigid and a node has no scale, so one part cannot be both a set sail and a furled one, a stack of containers aboard and an
empty deck. Such a thing is modelled as **two parts in the same place, of which a joint's value says which one is there**:

```toml
[nodes.C_mainsail]
parent = "C_boom"
group = "sails"
label = "Mainsail, set"
seen = { joint = "J_main_halyard", from = "halyard.half" }     # there from the middle of the hoist upward

[nodes.C_mainsail_stowed]
parent = "C_boom"
group = "sails"
label = "Mainsail, stowed on the boom"
seen = { joint = "J_main_halyard", to = "halyard.half" }       # there below it
```

- `seen = { joint, from, to }` on a `C_` node other than the root. The part is there while the joint stands **at `from` or beyond it and
  short of `to`**; one of the two may be left out, and then that side has no end. `from` and `to` are expressions. Two parts that share
  one number, the one's `to` and the other's `from`, are never there together and never both away. There is nothing else to it: no size
  that changes, no fading.
- The joint is one that somebody sets: an ordinary joint with one value (not a ball), not one that follows another or that a linkage
  moves. Give it a motion that is true (the halyard's car on the mast, the furler's drum, a hatch cover) where there is one, so that its
  value has a meaning and a unit; it needs its entry in `[motion]` like any other.
- A part that is not there takes **all that hangs under it** with it: its child parts and surfaces. Reference frames stay.
- Whoever sets the joint chooses: a scene's setting, a page's control, a run's signal, `--pose` of a tool. Nothing new carries the state.
- The description file and the GLB node's `extras` both carry `seen` as written, with numbers. The GLB itself holds every part, at the
  neutral pose: **a reader that does not know the rule draws both forms at once.** So choose the neutral of the joint, and the shapes,
  so that this is the smaller harm (a furled sail as thin as its foil inside the set one), and say in the asset's hand-over which
  readers do not know the rule yet.

**One definition.** `shared/pose.ts`: `unseen(parts, joints, values)` gives the parts that are not there in a pose (a joint left out
stands neutral, followers are worked out first), `isSeen(seen, value)` the test for one. The numbers are written rounded to 6
decimals, so the line lies 1e-6 before the number written. Nobody repeats the test.

**Who keeps to it.**

| Reader | What it does with a part that is not there |
|---|---|
| a scene's 3D view, the component page, the drive page (`viewer/src/room-assets-renderer.ts` PlacedAsset) | not drawn, not picked, casts no shadow, not on the plan; the component page also leaves it out of the cut and repaints when a run changes which parts are there |
| the asset viewer and the pictures of `bun run render` (`viewer/src/engine.ts`) | not drawn |
| the clearance sweep (`tools/clearance.ts`) | not measured in that pose. Where it is not there at rest, a pair with it is compared with the pose nearest to rest in which both are; the joint that brings it counts as displaced, so the corner poses hold it against what the other joints move. Two parts that are never there together are never measured |
| the ways out and see and reach (`tools/ways.ts`, `generator/sight.ts`) | not in the way, in the pose the component page shows |
| the solids check, budgets, weights as drawn | **counted like any part**: both forms are in the file, and each is weighed and must be a sound solid |
| the Norway page and World | do not know the rule yet: they draw both forms. They are to read the same helper |

**Limits.** A real lamp (a light a node carries, `kit.lamp`) under a part that is not there still shines; a joint dragged by hand in a
scene changes which parts are there when it is let go, not while it moves. The build refuses `seen` on a datum or surface, a joint it does
not know or that another moves, and a range the joint never reaches.

## 6. What a component module exports

`assets/<asset>/src/<group>.ts` (the function body is illustrative):

```ts
import type { Ctx, GroupModule } from "../../../generator/assemble.ts";

export const components: GroupModule["components"] = {
  C_stand_shelf: (c: Ctx) => {
    const k = c.kit, [sx, sy] = c.arr("stand.shelf_size"), t = c.p("stand.shelf_thickness");
    return k.part("shell_white", k.translate(k.extrude(k.roundedRectOutline(sx, sy, c.p("stand.shelf_radius"), 8), t), [0, 0, -t]));
  },
};
export const omitted = { C_x: "reason it is left out on purpose" };   // optional
```

| Item | Contract |
|---|---|
| `components` | a function per node id of this group that should have a mesh (`C_` components and `S_` surfaces) |
| Function input `c` | `id`; `side` (`"L"`, `"R"`, `null`); `sy` (+1 for left and unsided, −1 for right); `p(key)` a number; `arr(key)` a list; `kit` the geometry kit |
| Function output | one `Part` or a list: `{ material, mesh }` with `mesh = { positions, normals, uvs?, indices }` in the component's own frame |
| Materials | a key of the palette (section 7); anything else stops the build |
| Merging | parts of one component with the same material are merged; **each remaining part is one draw primitive** |
| Surfaces | every part of an `S_` node needs texture coordinates in 0–1 (`kit.sheet`, `kit.arcSheet`): u = 0 at the operator's left (+Y), v = 0 at the top; the face looks toward −X in its own frame. Every `S_` surface is also a target for [live screen content](../50-implementation/live-screen-content.md): its size, flatness (thinner than 2 mm) and facing come from the mesh and the posed node frame, and in step 1 only flat surfaces not facing up are offered |
| Left and right | write the left part and mirror the **mesh** (`kit.mirrorY`) for the right; frames are never mirrored |
| Numbers | no dimensions in code; read them with `c.p` / `c.arr`. Every read is recorded against the component (a surface's reads count toward its parent component; reads by the node's mount and joint expressions count too) |
| `omitted` | id → reason. A node with neither a function nor a reason is reported "missing" and fails `check` and `dist` |
| Mesh validity, checked at build for every part | finite positions and texture coordinates; at least one triangle; normals of unit length (±0.001); indices in range; no zero-area triangle; no triangle wound against its normals; not collapsed to a line or point |
| Partial builds | `--only <group>` imports only that group's module; the frame tree, joints and datums are still built from the spec |

The kit's operations are listed in `generator/README.md` (box, rounded box, cylinder, tube, sphere,
extrude, revolve, loft, arc sweep, tube along a path, faceted cage, prism, screen sheets, outlines,
transforms). Kit primitives sit on z = 0 and grow upward, centred in x and y. Closed solids for machines are in `generator/` too and
refuse an open edge: `skin.ts` (turned parts with holes, bolts, plates, pipes, free shapes), `lattice.ts` (housings with openings, frames, lugs), `casting.ts`
(cast bodies with nozzles), `drum.ts` (stands), `blades.ts` (impellers), `panels.ts` (curved sheet with a thickness, ribbons on it, soft boxes with a real radius on every edge: bodies, linings, upholstery, bags).
More builders of closed solids stand beside them: `field.ts` (cast and welded bodies with cavities and fillets, told as distances that are joined and cut), `wheel.ts` (a wheel on a soft tyre),
`rotor.ts` (propellers and their motors), `wing.ts` (wings and tails), `lens.ts` (the eyes and small lamps of machines), `enclosure.ts` (sheet-metal
housings with doors, louvres, breakers and glands), `flat-panel.ts` (displays with a bezel, a bracket, a column and a base), and what makes a machine look built: `machine-dress.ts`
(pipe flanges, frames with their bolts, a motor's feet, ribs and terminal box, slotted guards), `valve-dress.ts` (motor drives, hand wheels, conduits, cabinets) and `vessel-dress.ts` (weld seams, nozzle pads, trunnions, bolt chairs, lagging). For road vehicles: `lorry-cab.ts`
(a lorry's cab as one curved skin with what is cut from it, its dashboard and steering wheel) and `road-fittings.ts` (number plates, mirrors, round lamps, dials). An asset never imports another asset's `src/`.

**Lamps.** A component function may also return lamps with `c.kit.lamp({...})` beside its parts: a `spot` (position,
direction, half beam angle, soft edge) or a `strip` (a lit rectangle of a length and width facing a direction), each
with a colour (`c.kit.cctColour(kelvin)`) and a relative visual brightness (1 = a typical desk downlight). Their numbers
are parameter records like any other (beam, colour temperature: usually assumed; brightness: invented, cosmetic). The
viewer turns them into real lights; they show the character of the light, not lux.

**Lamps that are switched.** A part that is a lamp of the thing itself, such as a vehicle's indicators, carries `lit = "#rrggbb"` on
its node in the spec: the colour it glows in when it is switched on. Off, it is as built. Beside it, `lamp = "<word>"` names the
signal that switches it on (for a vehicle: `blue`, `head`, `brake`, `reverse`, `left`, `right`); whoever drives the thing finds the
lamps to light by that word, never by part names. The build refuses one without the other. Each lamp that is switched on its own is a
part of its own, and whoever lights it lights that part's own meshes, never a material that other parts share (one lens material may
serve lamps of several colours). How a lamp flashes, and which lamps are on when, belong to whoever drives the thing, not to the
asset. The render tool shows lamps on with `--lit <parts>`.

## 7. Materials palette

Defined in `generator/materials.ts`; colours are written in sRGB and converted to linear values in
the GLB. These are the shared ones; the upholstery and the platform were lightened on 2026-12-02 so the rig reads in a demo (the
owner: "too dark"; the photos show both black). An asset adds its own in its spec (`[materials]`), as every machine does:

| Key | Colour (sRGB) | Metallic | Roughness | Use |
|---|---|---|---|---|
| `shell_white` | `#f1f1ee` | 0 | 0.42, clearcoat 0.25 (roughness 0.3) | moulded shells, rim, columns, shelf, monitor arm |
| `leather_black` | `#4a4c52` (`#2a2b2f` until 2026-12-02) | 0 | 0.60 | upholstery: cushions, armrest pads, headrest |
| `plastic_black` | `#1e1f21` | 0 | 0.64 | plates, housings, grips, pedal frame |
| `panel_dark` | `#2a2d33` | 0 | 0.75 | dark inset panels |
| `deck_dark` | `#4a4f57` (`#1f2228` until 2026-12-02) | 0 | 0.85 | deck panels |
| `plinth_dark` | `#3c4047` | 0 | 0.70 | the platform's plinth and base (`plastic_black` until 2026-12-02) |
| `rubber_black` | `#1c1c1e` | 0 | 0.62 | bellows, pedal pads |
| `metal_dark` | `#3a3c40` | 1 | 0.58 | dark metal: mechanisms, pedal arms |
| `metal_bright` | `#c9cbd0` | 1 | 0.28 | bezels, key switch |
| `glass_black` | `#050506` | 0 | 0.30 | screen bezels, unlit glass |
| `estop_red` | `#c8171b` | 0 | 0.40 | emergency stop head |
| `estop_yellow` | `#e9bd16` | 0 | 0.50 | emergency stop base |
| `screen_main` | black, emissive image 1024 × 256 px | 0 | 0.60 | main monitor's lit area |
| `screen_touch` | black, emissive image 512 × 256 px | 0 | 0.60 | touchscreen's lit area |
| `screen_process`, `screen_process_b`, `screen_trend`, `screen_trend_b`, `screen_overview`, `screen_console` | black, emissive image | 0 | 0.50 | control-room displays: abstract process pictures without text |

A clear material has an `opacity` between 0 and 1 in the asset's `[materials]` (the jars and covers of the vital battery): how much it hides
of what is behind it. It becomes the GLB's alpha and casts no shadow. A cut gives it no cut face; its far side is drawn instead, so that a clear
liquid stays seen where the cut opens it. The sight check of `[work]` still counts it as something that hides.

The screen images are generated by code (neutral tiles, no photo content, no text) and embedded
as PNG. No logos, decals or text anywhere on the model.

A spec's own material becomes a lit screen with `screen = "<name>"`: the name of a built-in picture in
`generator/textures.ts`; only that asset's GLB embeds it, and an unknown name stops the build. It is written in the
spec as `[materials] x = { ..., screen = "<name>" }`. The video wall uses it for its plant-overview picture
`screen_wall` (2048 × 576 px), which the supervisor desk's display shows too
([the control-room demo](../50-implementation/control-room-demo.md#the-video-wall); added 2026-12-01).
Two more, for vehicles (2026-12-14): `screen_vitals` (512 × 384 px, a patient monitor's heart trace, pulse and breathing) and
`screen_map` (640 × 400 px, a navigation map with a route).

## 8. The GLB

| Aspect | Convention |
|---|---|
| Container | binary glTF 2.0, one file, one buffer; `asset.generator = "synergon generator"`; `asset.extras = { asset, schema: "synergon-glb/1", frame }` |
| Scene | one scene, one root node (Rig B's is `C_rig`) |
| Nodes | one node per component, assembly, joint frame, reference frame and surface; `name` = id; only `translation` and `rotation` are used (no scale, no matrix); zero translation and identity rotation are omitted |
| Hierarchy | parent → joint frames (outermost first) → node. A joint is a node, not an animation or skin |
| Stored pose | every joint at its `neutral` value. Controls neutral; adjustments as photographed |
| Meshes | at most one mesh per node, named `<id>__mesh`; one primitive per material; triangles (`mode` 4); attributes `POSITION`, `NORMAL`, and `TEXCOORD_0` only where the part has texture coordinates; indices 16-bit, or 32-bit above 65,535 vertices |
| Materials | named by palette key; metallic-roughness model; `KHR_materials_clearcoat` on `shell_white` (listed in `extensionsUsed`); screens have `emissiveTexture` with factor 1 |
| Textures | PNG, embedded; linear filtering with mipmaps; clamped |
| Precision | positions, normals, texture coordinates and translations rounded to 1e-6, quaternions to 1e-7, stored as 32-bit floats |
| Determinism | no timestamps, no random identifiers: the same source gives the same bytes |
| Equal data | with `equal_once = true` in the spec's `[budget]`, lies in the buffer once (four wheels alike cost one); each use has a buffer view of its own, so every reader works as before |
| Not used | animations, skins, cameras, lights, Draco or meshopt compression, multiple scenes |

`extras` on each node:

| Node kind | `extras` |
|---|---|
| component, assembly, surface | `{ id, kind: "component" \| "surface", group, class, label, assembly?: true, lit?: "#rrggbb", lamp?: word }` |
| joint | `{ id, kind: "joint", joint: { type, axis, lower, upper, neutral, unit, kind, evidence, locked, signal, follows } }`, `follows` only where another joint moves it |
| reference frame | `{ id, kind: "datum", label }` |
| a component with lamps | the component's extras plus `lamps: [{ kind: "spot" \| "strip", at, dir, colour, intensity, angle?, penumbra?, length?, width? }]` in the node's frame (metres, Z up) |

A consumer that reads only the GLB can therefore find and pose every joint without the manifest.

## 9. The description file (`<asset>.manifest.json`)

Schema `synergon-manifest/1`. Types are in `shared/manifest.ts`. All positions, boxes and axes are in
the model frame at the neutral pose.

| Field | Type | Content |
|---|---|---|
| `schema` | string | `"synergon-manifest/1"` |
| `asset`, `title` | string | asset id (`rig-b`) and display title |
| `conventions` | object of strings | plain-language statements of `units`, `frame`, `gltf`, `names`, `joints`, `positions`, `classes` |
| `build` | `{ partial, only }` | `partial` is true for an `--only` build; `only` lists the groups built |
| `groups` | string[] | group names, in spec order |
| `components` | object[] | every `C_` node, assemblies and root included (53 as of round 2); see below |
| `surfaces` | object[] | every `S_` node, same record shape with `kind: "surface"` (2) |
| `joints` | object[] | every joint (20); see below |
| `datums` | object[] | every `D_` node (23 on 2026-11-25, 25 on 2026-12-24): `id`, `parent`, `label`, `origin`, `x_axis`, `z_axis`; where the spec gives a `port`, also `port` (`class`, `dir`, `wiring`, `count`, `load`, `rating`; [cabling layer](../50-implementation/cabling-layer.md)); where the spec gives a `profile`, also `profile` ([t, radius] pairs: the named component's mesh cut across the datum's z axis, t from its origin; the grip handles') and `hold` (a parameter list copied beside it), and with `bins` also `section` (at each height of `profile` the radius in that many directions evenly round the axis, from the datum's x axis counter-clockwise about z; since 2026-12-03, the grip handles'); where it gives a `surface`, also `surface` ([x, height, y from, y to]: how far the named component stands out along the datum's z at each x within `band` along y, the y range where it stands within `edge` of that height; the pods' inner sides), `band` and `edge`; where it gives a `view`, also `view` (a place to look from: `label`, `across` and `high` in radians, `zoom`, `mirror`, `head`, `look`) |
| `motion` | object | the spec's expected-motion table, unchanged |
| `whole` | list | the spec's `whole`: parts the page's cut goes round; absent without it |
| `ways` | list | how the product is taken apart, in order: `node`, its `moves` in metres, the parameter `param` that states them, and `with`, the part that takes it along; absent without a `[ways]` table |
| `work` | list | work that people see and reach: `opening`, or in the open `stand` (the place, what it is `on`, the part `over` which they reach), the `points`, `range` (how far the sizes can be off together) and `sight`: for every opening or place and every eye height which points are in sight, how high the model fills the place where somebody stands, and how high and how far from them the part is that they reach over; absent without a `[work]` table |
| `omitted` | `{ id, reason }[]` | components left out on purpose (empty as of round 2) |
| `missing` | string[] | nodes with neither mesh nor reason; must be empty |
| `not_built` | string[] | nodes skipped by a partial build |
| `materials` | object | per palette key, the asset's own materials included: `color` (sRGB, 3 numbers), `metallic`, `roughness`, `note`, and where the material has them `emissive` and `texture` (the swatch's `file`, `tile`, `gain`). The whole palette, used or not; clearcoat, opacity and a screen's picture are **not** listed here (**provisional**) |
| `parameters` | object | every resolved record by key (303 as of round 2); see below |
| `parameter_class_counts` | object | records per class |
| `parameters_unused` | string[] | keys read by nothing |
| `stage` | object | the spec's `[stage]`: `min` and `max` of the fixed frame of the orthographic pictures; absent without it |
| `layer` | string | the spec's `layer`, the information layer the product belongs to (`cabling`); absent without it |
| `totals` | object | `triangles`, `vertices`, `primitives`, `nodes`, `meshes`, `materials`, `textures`, `bbox { min, max }` |
| `glb` | object | `file`, `bytes`, `sha256` of the GLB written with this manifest |
| `light` | object | the light version for far away (section 12): its `file`, `bytes`, `sha256`, `triangles`, `primitives`, and `fine`, the records that `params/light.toml` replaced; absent without a `[light]` table |

Component and surface record:

| Field | Content |
|---|---|
| `id`, `kind` | node id; `"component"` or `"surface"` |
| `group` | group name; `null` for the root |
| `parent` | parent **node** id (joint frames in between are not named here); `null` for the root |
| `label` | plain label from the spec |
| `tags` | tags from the spec (**provisional** vocabulary; see [Decomposition](decomposition.md)) |
| `assembly` | true if the node has no mesh by design |
| `from` | the spec's `from`: the side the component page first shows this part from; only where the spec states it |
| `lit`, `lamp` | a switched lamp: the colour it glows in when on (`#rrggbb`) and the word of the signal that switches it on; only on such parts |
| `class` | least certain class among the non-cosmetic parameters the node reads; `null` if it reads none |
| `class_counts` | number of parameters read, per class |
| `params` | sorted keys of the parameters read |
| `triangles`, `primitives`, `materials` | size of its mesh; palette keys, one per primitive |
| `bbox` | `{ min, max }` of its mesh; `null` without a mesh |
| `origin` | position of the node origin |

Joint record:

| Field | Content |
|---|---|
| `id`, `node` | joint id; name of its node in the GLB (the same) |
| `parent` | the node, or the previous joint of the chain, that this joint frame hangs on |
| `child` | the node that this joint chain carries |
| `type` | `revolute`, `prismatic` or `ball` |
| `axis` | unit vector in the joint frame; `null` for a ball |
| `lower`, `upper` | limits; for a ball, how far each of roll, pitch, yaw may deviate from its neutral |
| `neutral` | value stored in the GLB; a number, or `[roll, pitch, yaw]` for a ball |
| `unit` | `"rad"` or `"m"` |
| `kind` | `adjustment` (set up before use) or `control` (moved during use) |
| `evidence` | `seen`, `inferred` or `assumed` |
| `locked` | true: a script may not move it without `force` |
| `signal` | stable name a simulator binds to; `null` for adjustments |
| `follows`, `says`, `shown` | as in the spec (section 5), each only where the spec states it: the joint that moves this one with its pairs of values, the names of its two ends, and where the component's own page first shows it |
| `rest` | `{ t, q }`: the stored node transform in its parent frame, at neutral |
| `origin` | position of the joint frame |

Parameter record: `key`; `value` (SI); `unit` (`m`, `rad` or `1`); `given` and `given_unit` (as
written in the file); `range` (SI, optional); `class`; `basis` (optional); `tier`; `evidence`;
`fact` and `fine` (optional, as written); `source` (file name); `replaces` (file whose record this one replaced, optional).

## 10. Three kinds of variable

| Kind | Example | Where it lives | To change it |
|---|---|---|---|
| Design parameter | deck length, column spacing, monitor curvature, a shell outline | parameter record; baked into geometry and mount frames | edit the record, rebuild (0.13 s) |
| Adjustment | seat slide, monitor height and tilt, armrest pad position | joint with `kind: "adjustment"`; its limits and neutral are parameters | pose the joint node; no rebuild. Changing limits or the photographed value is a design-parameter change |
| Runtime control | joystick deflection, pedal travel | joint with `kind: "control"` and a `signal` name | pose the joint node from the signal |

Not yet in the contract (**provisional**, planned): on/off and lit states of buttons, key switch and
emergency stop (they are nodes without joints or state today); named poses stored with the asset.

## 11. The shared pose definition

`shared/pose.ts` is the single definition, imported by the generator (to write the GLB at neutral)
and by the viewer (to pose).

```
joint node transform(value) = mount · motion(value)
mount          = pose(pos, rpy) of the joint frame in its parent
motion(value)  = revolute:  rotation about axis by value, right-hand rule
                 prismatic: translation along axis by value
                 ball:      Rz(yaw)·Ry(pitch)·Rx(roll), value = [roll, pitch, yaw]

to pose a loaded GLB:   transform(value) = rest · motion(neutral)⁻¹ · motion(value)
limits:                 lower ≤ value ≤ upper;  ball: lower ≤ valueᵢ − neutralᵢ ≤ upper for each i
```

For revolute and prismatic joints `motion(neutral)⁻¹ · motion(value)` equals `motion(value −
neutral)`. For a ball joint it does not in general; use the formula above. (The manifest's
`conventions.joints` sentence describes the short form and is imprecise for ball joints; the code
and this page are authoritative.)

**Conformance test.** `tools/glb_inspect.py` is a second implementation in Python that shares no
code with the generator. On every `bun run check` it poses each joint at five values (lower, upper,
neutral, 37 % and 81 % of the range; three values for a ball), 96 poses in all as of round 2, and
its 3 × 4 matrices must agree with `shared/pose.ts` within 2e-6 (largest difference seen: 2.4e-8).
A third consumer must pass the same comparison.

## 12. Budgets

Enforced by `bun run check` (C-14, C-18, C-19) for every asset. One node with two materials is two draw primitives, usually the tighter limit.

| Quantity | Limit | Rig B, round 2 |
|---|---|---|
| Triangles, whole asset | ≤ 150,000 | 28,042 |
| GLB size | ≤ 4 MB | 0.72 MB |
| Draw primitives in the GLB | ≤ 80 | 67 |
| Draw calls of a still default view in the viewer | ≤ limit + 2 | 68 |
| Frame rate at 1600 × 1000, headless | ≥ 55 fps (warning below) | 60 fps (the display rate caps it) |
| Build time | "well under 5 s" (brief) | 0.13–0.2 s |

An asset may state other limits in its spec (`[budget]`, section 5), and the check then holds it to those.

**A light version for far away** (`[light]`, `generator/light.ts`). An asset that is seen from a distance (traffic in a driving simulation) may
have a light version beside it, `<asset>.light.glb`, which the build makes from the same parameters, spec and generators: never a second model. It builds
only the spec's `[light] groups`; the other groups' parts stay as empty frames with their joints, so that it moves by the same signals and what follows a
joint still follows it. Reference frames are left out. `params/light.toml` gives other numbers, in each record's own unit, only for records marked
`fine = true`; what the light version draws no finer or leaves out of the parts it builds (inner faces, small trim) is said by switches of the asset's own,
records that are 1 in the full model and 0 in `light.toml`. The description file names it under `light`; the check holds it to its `triangles` and every part
it builds to the full model's place and box within 20 mm. Judge it by pictures beside the full model from the distances it is meant for. The first was the
[emergency ambulance](../74-ambulance/overview.md)'s; the fire engine, the patrol car, the tipper truck and the regional train have one too. The library serves it beside the model (`light.glb`, the release's `lightUrl`), and the Norway page shows it
from 40 m on (`worlds/norway/lighter.ts`, `vehicle.ts`): both models move and light their lamps alike. A lamp that is to be seen from afar has to be in a group the light version builds.

## 13. What is provisional

| Item | Why it may change |
|---|---|
| `D_eye_provisional` | an alias of `D_eye_median`, kept for older references; remove at version 2 |
| Tag vocabulary | eleven flat words in use; code reads two of them, `surroundings` and `load` (section 5); an assessment phase will need role, body part, priority |
| Screen surfaces | their normal, size and curvature are in the parameters, not in dedicated manifest fields |
| States of Rig B's buttons, key switch and emergency stop; named poses | not modelled. A lamp of a thing can be switched (`lit` and `lamp`, section 6), and a joint can say where the component's page first shows it (`shown`, section 5); Rig B uses neither |
| `materials` in the manifest | no clearcoat, no opacity, no picture of a screen |
| Evidence for `photo` values (photographs) | free text; a link to a measurement record is planned |
| `evidence: assumed` ⇒ `locked: true` | not enforced by the spec loader, and no longer true of the data: on 24 December 2026, 24 joints of ten assets are assumed and not locked (the task chair's three, two desks' heights, the wheel loader's levers and pedals among them) |
| Per-component mesh export (OBJ) and batch export of frames for many poses | planned for assessment tools; not implemented |
| Not in the contract | several user positions at one interface; a module level in the names of repeated identical units; motion that is passive (a suspension); a reference that is a region; a mark that a value filled from a standard cannot be assessed against that standard; a class for a value that is a tool's output |

**What the checks prove.** That the GLB, the description file and the spec agree, that the files are valid and, with `[ways]`, that the solids are
closed and the parts come out. They do not prove that the real object is built or moves that way, that a size is right, or that
the asset looks like what it is. That rests on the sources, on a fresh reviewer and, for an object that stands somewhere, on a tape.

## 14. Character assets (the manikin)

The manikin is a second kind of asset: a skinned, morphed character in glTF's own frame, built on a Mac in the avatar
lab and committed as compressed binaries (the owner's decision 3 of 2026-11-25). Sections 1 to 13 do not apply to it;
this section does. Where the lab's package format (`work/avatar-lab/FORMAT.md` v0.5) and this section differ, this
section is the product's rule. Who builds what: [tools/manikin-build/README.md](../../tools/manikin-build/README.md);
the libraries and the choice behind it: [Manikin approaches](manikin-approaches.md).

### 14.1 Files

```
assets/manikin/
  CREDITS.md                       every third-party part, its author and licence; the CC-BY credit line to show
  params/packaging.toml            compression settings and budgets (records as in section 4); owner: packing
  params/runtime*.toml             the viewer's run-time numbers; owner: the viewer
  operator-m/, operator-f/         the dressed operator (VD/REVIEW-10), one per sex
    <name>.avatar.json             the manifest (lab format v0.4/0.5, plus tones, encoding, provenance, packaging)
    <name>.glb                     skeleton, skinned meshes, GPU morph targets, materials; its images by URI:
    textures/*.ktx2                the default tone's textures, the GLB's images moved out byte for byte (14.6)
    **/*.top.bin                   the top part of each KTX2 file in two parts (14.6, "First and top parts")
    <name>.shape.bin               the body's shape file;  <name>.wear.shape.bin: garments', props' and hair's
    maps/mask_*.png, cover_*.png   body-hide masks and cover maps (PNG: the viewer combines them on a canvas)
    maps/*.ktx2                    the posed fold map of the seated trousers
    tones/<tone>/*.ktx2            what another skin tone replaces (skin albedo, skin ORM, lash and brow texture)
    poses.json, PROVENANCE.json
  clips/m/<person>/<clip>.glb      motion clips baked per packet person, for operator-m (f the same)
  shared/maps/*.ktx2               the fabric weave detail maps both sexes use
```

Every path inside a manifest is relative to the manifest. A package's `PROVENANCE.json` lists every file it uses (its
own and `../shared/...`) with bytes and SHA-256, the lab package and repository revision it came from with the
checksums of the lab files read, its sources with licences, the build and pack commands and settings, and its
budget reading. Nothing else may be in a package folder, and nothing may be a symbolic link.

### 14.2 Units, axes and the rotation into the rig

| Item | Rule |
|---|---|
| Units | metres; joint rotations in the manifest's `dofs` in degrees (lab format) |
| Axes | glTF's: **+Y up, +Z the way the character faces, +X the character's left**; right-handed |
| Origin | between the feet: soles on y = 0 (the dressed packages are lifted by the 28 mm shoe sole, `rest.soleHeight`), pelvis on x = z = 0 in the rest pose |
| Rest pose | the authored A-pose (`rest.pose`, `rest.note`); unit scale on every joint |
| Into the rig's model frame (Z up, X forward, Y to the operator's left; section 2) | `x_rig = z_char`, `y_rig = x_char`, `z_rig = y_char`: a rotation of 120° about (1, 1, 1), quaternion (x, y, z, w) = (0.5, 0.5, 0.5, 0.5); then a translation to the seat |
| In the viewer's Y-up world, under the rig's root node (which turns the rig's Z-up into Y-up, section 8) | a rotation of +90° about +Y, quaternion (0, 0.7071, 0, 0.7071): the character's +Z (forward) becomes +X (the rig's forward), its +X (left) becomes −Z (the rig's left) |

Left and right are the character's own; seated in the rig they are the operator's (section 2), the same side.

### 14.3 Joint names

One skeleton per package, shared by every skinned mesh: **102 joints**, Unreal-mannequin names in lower case with
sides `_l` / `_r`, unique across joints, meshes and materials (three.js renames duplicates).

| Group | Joints |
|---|---|
| Trunk and head | `root`, `pelvis`, `spine_01` … `spine_05`, `neck_01`, `neck_02`, `head` |
| Arms (each side) | `clavicle`, `upperarm`, `lowerarm`, `hand`; fingers `thumb_01…03`, `index_metacarpal`, `index_01…03`, and the same for `middle`, `ring`, `pinky` |
| Legs (each side) | `thigh`, `calf`, `foot`, `ball` |
| Twist joints (driven, never animated) | `upperarm_twist_01`, `_02`, `lowerarm_twist_01`, `_02`, `thigh_twist_01`, `_02`, `calf_twist_01`, `_02` on each side, at about one and two thirds of the segment; the manifest's `drivers` (type `twist`) say how |
| Helper joints (driven, 16) | `knee_front`, `glute`, `hip_belly`, `groin`, `armpit_chest`, `armpit_arm`, `shoulder_front`, `lap_thigh` on each side: they hold volume where skin folds |
| Eyes | `eye_l`, `eye_r`, and the lids `eyelid_upper_l`, `eyelid_lower_l`, `eyelid_upper_r`, `eyelid_lower_r` (the manifest's `eyes` block) |

The manikin uses none of the rig's `C_/J_/D_/S_` names. The degrees of freedom a person can be posed by are the
manifest's `dofs` (ids such as `shoulder_l.flex`, `elbow_r.flex`); clinical angles map onto them by `packet.angles`.

### 14.4 Skins

| Attribute | Content |
|---|---|
| `JOINTS_0`, `WEIGHTS_0` | a complete four-influence set (a least-squares fit), for any glTF reader; three.js renormalises it |
| `_JOINTS8_0`, `_JOINTS8_1` (unsigned byte), `_WEIGHTS8_0`, `_WEIGHTS8_1` (float) | **the eight influences** the viewer skins with, in every pass; the eight weights of a vertex sum to exactly 1 |
| `_DQS` (float, 0 … 1) | the dual-quaternion mask: 0 linear blending, 1 dual-quaternion skinning, mixed in between (shoulders, hips, knees, wrists, twist zones); garments and shoes carry the mask of the body under them |
| `_SRC` (float, integer values) | on every mesh whose shape is baked on the CPU: the row of its vertex in the shape file (vertices split at UV seams share a row) |

Rest transforms are translation and rotation only; at most 256 joints (`JOINTS_0` stays unsigned byte).

### 14.5 Morph targets and shape data

- **Body shape is baked on the CPU** from the shape files when a body control moves (manifest `shape.bake`): positions
  and normals of the listed meshes are rewritten, normals on the source topology. 40 shape components per sex,
  driven by `shape.model` from the survey controls (`shape.controls`; stature, weight and 36 more dimensions);
  joints follow by `shape.jointDeltas`; read-backs are `shape.measures`. Control and measure ids are the lab's
  (`eyeheightsitting`, `buttockkneelength`, `poplitealheight`, …) and must not be renamed: the rig binding reads them.
- **Shape files** (`encoding: "meshopt"` in the bake entry): two meshopt vertex streams. `base` (`stride` 12): float32
  x, y, z per row. `deltas` (`stride` 8): int16 x, y, z and a zero per row, all rows of target 0, then target 1, and so
  on. Decode each with `MeshoptDecoder.decodeGltfBuffer(target, count, stride, bytes, "ATTRIBUTES")`; a delta in metres
  is `int16 / 32767 × targetScale[k]`, as in the lab's uncompressed layout (`quantisation` gives the step: 0.02 mm for
  the body, 0.04 mm for garments, props and hair).
- **GPU morph targets** are left to what the CPU bake does not cover: pose correctives `pc_*`,
  the trousers' cloth correctives `cloth_trousers_*` (driven by the manifest's `clothCorrectives`), and the shape
  components `pc00` … `pc39` of the meshes the bake does not list (eyeballs, tear line, lashes). Names in `mesh.extras.targetNames`; at most 40 per mesh.

### 14.6 Materials and tones

- The material name selects the viewer's recipe, as in the lab: `skin*`, `eye*`, `lashes*`, `hair*`, `cloth*`,
  `prop*`, `glasses*`; the manifest's `materials` block holds what glTF cannot say (skin micro-normal, iris
  colours, cloth detail maps and their scale, clear coat).
- Textures are KTX2 (`KHR_texture_basisu`), in files beside the GLB (`textures/`, the GLB names them by URI; inside the
  GLB they kept the server from compressing its geometry): colour maps ETC1S (sRGB), normal maps and the props' occlusion-roughness-
  metal maps UASTC (linear), occlusion-roughness maps without metal ETC1S; mipmaps in the file, box-filtered. Masks
  and covers stay PNG. **Every texture's width and height are whole 4 × 4 blocks at both parts' largest level** (a
  multiple of 8 with one level dropped): a browser without ETC2 and ASTC (Firefox on a Mac, desktops on Windows and Linux)
  transcodes Basis to BC1/BC3/BC7, and WebGL refuses any other size there; the texture then samples black
  ([the light in the 3D view](../50-implementation/lighting.md#firefox-the-inside-out-garments)). The packer resamples to
  the nearest such size (a tiling map across its wrapped edges) and refuses to write anything else; `bun run check` too.
- **Tones** (`tones` block, dressed packages): one geometry, three skin tones (`light` the default, `medium`, `dark`).
  A tone names the KTX2 files that replace a texture (`"<material>.<slot>"` → file; none for the default tone, whose
  textures are the GLB's), the complete manifest entries of the materials it changes (replace, do not merge), and the
  glTF factors that differ (`gltfMaterials`, given for every tone, the default included).
- One outfit, as the designer passed it: work shirt, work trousers, safety trainer and cap always worn; glasses and
  headset optional; the collar band (in the lab merged into the trainer's mesh, one draw call fewer); the women's hair under the cap. Colourways are factors on neutral
  textures. Nothing outside this set is packaged.

**First and top parts.** So the operator can be drawn before all of its texture bytes have arrived, every KTX2 file of a
dressed package of at least `texture.split_min_bytes` (64 kB) is stored in two parts (`tools/manikin-build/progressive.ts`,
the last step of `pack.ts`; the layout in `shared/ktx2-levels.ts`):

| Part | File | Content |
|---|---|---|
| First | the KTX2 file's own name (`textures/skin8_m_light.ktx2`, `maps/…`, `tones/…`, `../shared/maps/…`) | a complete, valid KTX2 of the levels below the `texture.first_drop_levels` (1) largest: half the width and height, the same data format, key/value and supercompression data (less the dropped levels' image descriptors) and the same level bytes, so it transcodes to exactly the smaller levels of the whole texture |
| Top | `<name>.top.bin` | `KTX2TOP1`: the whole texture's width and height, the dropped levels' index entries and BasisLZ image descriptors, and their bytes |

First and top part joined (`joinKtx2`) are the original KTX2 file byte for byte; the packer checks this for every file. The
manifest's `progressive` block lists the GLB's image files (`images`, so a loader can ask for them before the GLB has
arrived) and each split file's top part (`top`). A reader that ignores the block (any glTF reader, the GLB alone) gets
half-size textures. The room viewer draws people from the first parts and replaces every texture of a package by the whole
one when somebody is drawn large ([textures on need](../50-implementation/several-people.md#textures-on-need), `Family.completeTextures`); from
then on the picture is the one whole textures give, to the pixel. Only BasisLZ and
Zstandard files of one layer and face are split (their levels need no alignment); PNG masks and covers stay whole.

### 14.7 Compression

Geometry: `EXT_meshopt_compression` without filters; every attribute keeps its lab data type (the viewer reads and
rewrites positions, normals, `_SRC`, `_DQS` and the eight-influence weights in JavaScript); values are rounded onto
power-of-two grids first (positions 2⁻¹⁶ m, the grids in `packaging.toml`). No `KHR_mesh_quantization`: it folds a
transform into the inverse bind matrices, which the viewer recomputes when the body shape changes. Vertices are in
fetch order (the manifest's vertex indices, `clothCorrectives.girth.probe`, are renumbered with them), triangles of
opaque meshes in vertex-cache order. Clips: meshopt with the quaternion filter (16 bits) and the exponential filter
(20 bits) for root and pelvis translation. The viewer needs three's `MeshoptDecoder` and `KTX2Loader` with the basis
transcoder (`basis_transcoder.js`, `.wasm`).

### 14.8 Budgets

Checked by `bun run check` (`tools/manikin-check.ts`) against `assets/manikin/params/packaging.toml`:

| Quantity | Limit | As packed, 2026-11-25 (textures split 2026-11-29) |
|---|---|---|
| First person's download (dressed man, light tone), as the server sends it, first and top parts | ≤ 10 MB | 9.37 MB (9.64 MB on disk; was 9.33 before the textures were split, 2026-11-29) |
| Any other person | ≤ 10 MB | dressed woman 9.71 MB (9.66 whole) |
| Another tone (first and top parts) | ≤ 2 MB | 0.70–0.74 MB |
| Motion clips of one sex, all | ≤ 8 MB, one clip loaded when played | men 2.99 MB (32 files), women 2.14 MB (26) |
| Triangles of the most an outfit can draw | ≤ 120,000 | 72,771 (dressed man), 74,544 (woman) |
| Draw calls of the same | ≤ 12 | 11, 12 |
| GPU texture memory per outfit, upper bound | ≤ 128 MB | 41.9 MB, 43.8 MB (the lab's uncompressed packages: 106 and 113 MB) |

### 14.9 Credits and checks

The work shirt and the work trousers are CC BY 4.0 and must be credited wherever the dressed manikin is shown (the
line is in `CREDITS.md`); the motion clips carry the CMU motion-capture terms and credit line. `bun run check` fails
on: a file that differs from its `PROVENANCE.json` checksum, or is unlisted, or is a symbolic link; a manifest naming
a missing file; a budget broken (texture bytes counted with both parts, GPU memory at the whole texture's size); a glTF validator error (the validator reads the image files beside the GLB) or warning the provenance does not accept as inherited from
the lab; a package or source without a licence, or a CC-BY author missing from `CREDITS.md`; a banned name in any file
or file name, binaries included. The committed binaries are exempt from the determinism check (section 8): they are
built on a Mac from the lab and are verified by checksum instead of rebuilt.
