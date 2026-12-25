# Writing components: the one-page guide

**Words used here.** A *root* is a folder of components. A *library type* is a component others build on; its *base* is
the more general type it says it `is`. A *document* (an exercise, a room) uses library types through *local types*: short
entries that say only what differs here.

A **component** is a folder of TOML files under a library root. The folder name is its name: small letters, digits and
hyphens. All the folder's `.toml` files are read as one. A root may hold a `library.toml` that lists its roles, any retired names and any
extra units.

```toml
# library.toml
[roles.patient-carrier]          # every role a component uses is listed here
[units]
nmi = { of = "length", factor = 1852 }   # optional; see Units below
```

## A library type

```toml
# ambulance/component.toml
label = "Ambulance"              # a plain name; without one, check warns
is = "dispatch-unit"             # optional: at most one base, and the base has no base of its own
roles = ["patient-carrier"]      # optional: what it serves as; each word listed in a library.toml

[origin]                         # how the values in this file are known
made = "agent"                   # who typed them in: "person", "agent" or "generated" (by a program)
class = "unsourced"              # see the classes below
evidence = "Carried over from the shipped exercise files; none names a source."
# checked = { by = "A. Person", on = 2026-12-09 }   # once a person has checked this file's values

[properties]
mobilize-time  = { unit = "s", required = true }   # a declaration: no value, a unit, perhaps limits
carry-capacity = "1 count"                         # a value: number, one space, unit
mobility-mode  = "road"                            # a word is a value as written
speed-factor   = 0.8                               # a ratio: a plain number, its unit is "1"
tilt-state     = { label = "Tilt state" }          # a declaration with no unit, for words or lists
seat-height    = { value = "0.47 m", range = 0.01, allowed = [0.42, 0.54] }
```

A property in table form may have `value`, `unit`, `class`, `evidence`, `made`, `range` (plus or minus, zero or more),
`allowed` ([low, high]), `required`, `replaces`, `label` (a plain name for people) and `was` (its earlier names, see Renames). Anything else is a fault. `class`,
`evidence` and `made` written on a property override `[origin]` for that property alone. A value is a word, a number,
`true` or `false`, or a list of those; nothing else (a date, for example) is accepted.

**Classes**, strongest first: `measured`, `document`, `photo`, `computed`, `assumed`, `invented`, `unsourced`. And
`decided`: a value someone chose, not a claim about the world. `class` and `evidence` say where a value comes from; `made`
says who typed it in (an agent copying a person's data sheet is "agent"). Use `unsourced` when nobody knows where a number
came from, never a stronger word.

**Units.** Write `"60 s"`: a number, one space, a unit. Not `60`, `"60s"` or `".5 m"`. The most general type that gives a
unit, with `unit = "..."` or with a value, sets it for every type below. You may write a value in another unit of the same
kind (`"1 min"` for a property in seconds), and it is converted. A plain number is a fault for a property that has a unit, unless that unit is
`"1"`, and a word is a fault for a property that holds numbers. `range` is in the value's unit (`"498 mm"` with `range = 2`). Write `allowed` in the unit given on the same line; if the line
gives none, in the property's unit. A unit nobody knows is `"?"`:
`{ value = 12, unit = "?" }`; such a value is counted, never converted, and limits are not applied to it. The units are
`1 % count s ms min h y m cm mm in m2 m3 mm3 l m/s kg t kg/s m3/s m3/h l/min kg/m3 N kN N.m kN.m Pa kPa bar MPa Pa(g) bar(g) MPa(g) K dK
W/(m2.K) rpm 1/h kg.m2 W kW MW kVA MVA J kJ kWh V kV A mA kA A.h Ohm Hz rad deg` (in `src/units.toml`). Each belongs to a sort (time, length, power and so on; `units.toml` names them). Prefer rewriting a value
in a unit of the table. To add a unit, write it in the root's `library.toml` under `[units]`: `of` is its sort, `factor`
converts it to the sort's first unit (`nmi = { of = "length", factor = 1852 }`; a new sort's first unit has factor 1). A factor is above 0, and a unit with an
offset, such as degrees Celsius, cannot be added: write temperatures in K (292 °C is `565.15 K`), the one unit of temperature. A
root may add units and roles, never change one. Units and roles added in any root may be used in every root read with it.

## A use: local types

A document that uses library types says only what differs, under `[types.<name>]`:

```toml
# exercise-a/component.toml
label = "Exercise A"
[origin]
made = "person"
class = "decided"
evidence = "Set for this exercise."

[types.ambulance-here]
is = "ambulance"                 # required: which library type (which may have a base)
[types.ambulance-here.properties]
mobilize-time = "0.5 min"        # only names the library type declares
```

The document's `[origin]` covers its local types too; `class`, `evidence` or `made` written on one property overrides it
for that property. A local type needs no label; its page uses its library type's. Its page is `exercise-a/ambulance-here`, and the
document's own page lists its uses. A second file of a component holds only what it adds; it does not repeat `label`,
`is` or `roles`.

## Which value is in force

1. **The nearest scope wins**: the local type, then its library type, then that type's base.
2. **One scope, one statement.** If two files of one component give different values, the property has no value
   (*contested*) until the file that should win says which file it overrules: `replaces = "datasheet.toml"` (or
   `"<root>/datasheet.toml"` when that file lies in another root). Files agree only if they give the same value, unit,
   range and class.
   A `replaces` that names no such file, or files that replace each other in a circle, are faults.
3. **Nothing is filled in or dropped.** Nobody stating a value gives *unset*, never 0. A required value nobody knows stays
   a fault until someone states it: never write a placeholder such as `"?"` or 0 to quiet the check. A value outside
   `allowed` is reported. A type below may make limits tighter, never wider, and every value's unit must be of the
   property's sort.
4. **Every answer has a trail** (who said what, nearest first) and flags, for example "less well known than a value it
   overrides" when the value in force has a weaker class than one it replaces or inherits over.

## Frames, ports, shape and carried

A component may also say where things are on it, where it connects, what its outline is, and keep facts for an app:

```toml
[properties]
seat-height = { value = "0 m", allowed = [-0.04, 0.04] }   # a joint's position is a property; allowed are its limits
power-load = { value = "350 W", class = "assumed", evidence = "The devices behind it." }
[frames.seat-joint]                # a named position: parent (another frame, or "origin"), pos [x, y, z] in metres,
parent = "origin"                  # rot a unit quaternion [x, y, z, w], label; Z up
pos = [-0.35, 0, 0.30]
joint = { type = "prismatic", axis = [0, 0, 1], use = "adjustment", locked = true, position = "seat-height" }
[ports.power-in]                   # kind is a word such as "power.c14"; dir is in, out or both;
                                   # count places (default 1)
kind = "power.c14"
dir = "in"
frame = "seat-joint"               # optional: the frame it sits at
values = { load = "power-load" }   # optional: the property that holds each of its values
[shape.model]                      # purpose: envelope, plan, display, collision, source, symbol
purpose = "display"                # how: stated, generated or received
how = "generated"                  # the file and its checksum; generator optional
file = "model.glb"
checksum = "sha256:<64 hex digits>"
[carried.my-app]                   # an app's own facts, here or on a port: kept in order and counted, never read
tier = { seat-height = "layout" }
```

### What a component is in the plant

A component that is also a part of one of Leitbild's plants says which, so that both apps lead to each other. For the
reference plant it does so at the top of `[carried.leitbild]`, and World's tests hold every number to that plant
(apps/world/tests/process-plant-shared-components.test.ts):

```toml
[carried.leitbild]
plant = ["serviceWaterPumpA", "serviceWaterPumpB"]      # ids in the plant; * is anything
name = "Service water pumps A and B, one in each safety train"
note = "..."                       # optional: a remark; alone where the plant has no such part
[carried.leitbild.values]          # a fact of this component = the plant's number, in the fact's unit
rated-flow = { plant = 1620, key = "nominalFlowKgPerS", times = 3.6 }       # the plant's key, and what turns it into that unit
efficiency = { plant = 0.6, key = "hydraulicEfficiencyFraction", why = "..." }   # they differ by more than 3 %: say why
inlet-temperature = { plant = 561.15, key = "initialCoolantInletTemperatureC", less = -273.15 }   # less: taken off after times (°C to K)
```

A part of another plant says the same in a table with the name of that plant's World plugin, `[carried.leitbild.lfr-1]`, with `title = "LFR-01"`, the plant's name for the heading on the component's page; a component may carry several.

Two more things an app's table may say, both read by Synergon's component page. `[carried.<app>]` with `demo = "<key>"` and
`label = "..."`: where the component runs in that app, a featured demo the page links to. `[carried.synergon]` with
`group = "..."`: the heading the component stands under in the gallery (without one, "Power plant").

A joint may say `locked = true` (it is not offered to a scene) and `assumed = true` (the joint is an assumption, not seen
on the thing: a locked one is offered all the same, "What a component offers a scene"). A joint's position is a length
for `prismatic` and an angle for `revolute` and `ball`. A ball joint names three
properties, three different ones, roll, pitch and yaw, each with its own limits:
`position = ["arm.roll", "arm.pitch", "arm.yaw"]`.

Frames are stored with every joint at its neutral, the value its position property states. A joint moved to a value v
sets its frame to stored · motion(neutral)⁻¹ · motion(v). For `prismatic` motion(v) slides along `axis` by v, for
`revolute` it turns about `axis` by v (right hand); for these two that is the same as motion(v − neutral). For `ball`,
v = [roll, pitch, yaw] in radians and motion(v) is the turn Rz(yaw) · Ry(pitch) · Rx(roll): roll about x first, then
pitch about y, then yaw about z, all three the fixed axes of the frame the joint is mounted in (stored ·
motion(neutral)⁻¹). That is not the turn by v − neutral unless the neutral is zero.

Each named frame, port and shape is stated once, in one file of the component; a second statement is an error, even an
identical one. A type with a base may not state them yet: they are not inherited.

## Parts and connections

A composite names the components it is made of and how they join (src/parts.ts):

```toml
[parts]                            # a part name: letters, digits, dots, hyphens, underscores
"P.1" = { is = "pump", label = "Feed pump A" }       # is: a library type, or "./x" for a local type here
"tank-A" = { label = "Tank", ports = { out = { kind = "water", dir = "out" } } }   # no is: a named part only
[connections.feed]                 # a = from, b = to; each a part and one of its ports
a = { part = "tank-A", port = "out" }
b = { part = "P.1", port = "inlet" }
```

A part has the ports its type has, those of the type's bases, and those it states itself. `check` reports a part
whose type is not found, a connection to a part or a port that is not there, and a component that is a part of
itself, directly or through other parts, local types or bases (`part-cycle`); for this check a type holds its
bases' parts. A part is stated once, like a frame.
A second root may add parts to a component of the first, in a file of its own: inner parts a person names (a pump's
motor, flywheel and seals) beside a generated kind. A type with a base may not state parts yet, and the digest locks
each part's type.

## Placement: a document's parts

An app's document (Synergon's scene) is a tree of parts placed in one another, and joined by connections. The package
reads only a part's `is`, `kind`, `label`, `at` and `parts`, and a connection's `a` and `b`; every other key is the
app's (src/place.ts). Nothing here enters a release or a digest.

```json
"workstation-a": {"kind": "workstation", "at": {"pos": [2.58, 7.0, 0], "turn": 75}, "parts": {
  "desk-a": {"is": "operator-desk@1", "at": {"pos": [0, 0, 0], "frame": "D_floor"}}}}
```

- `at = { pos = [x, y, z], turn, frame }` puts the part's frame `frame` (default `origin`) at `pos` in its parent's
  frame, turned `turn` degrees about +z, counter-clockwise seen from above. The frame a part is placed by is also the
  frame its own parts are placed in. A tilt lives inside a type, never in `at`.
- A part is a type (`is`, the app's name for a release) or an untyped part of the app (`kind`, a word the app defines,
  such as `room` or `person`): one of the two, never both. This `kind` is not a port's `kind`, its connector class.
  A part's id is a name, as a library part's is (`PART`). A thing an engine makes while a scene plays is named by its
  birth, `<engine>:<source>:<step>.<n>` (`made`, `madeOf`, `src/made.ts`); a name somebody gives holds no colon.
- `tree(parts, offerOf)` gives each part's path, parent and **pose**, depth-first in key order (JavaScript's order:
  integer-like ids come first). The pose is that of the frame the part is placed by (`at.frame`, its origin when none),
  in the root: an asset placed by `D_floor` has its `D_floor` there, which is not its origin when `D_floor` is offset in
  the type. A part without `at` is placed by the app, and so are its parts; they are still checked. Its faults:
  `bad-name`, `same-name`, `bad-shape`, `no-kind` (neither `is` nor `kind`), `is-and-kind`, `bad-at`,
  `no-frame` (a frame its type lacks, or any frame but `origin` on an untyped part) and `moving-frame` (a frame a
  joint moves, its own joint included).
- `offerOf(is)` is the app's answer for a type, `{ frames: { <name>: { moves } }, ports: { <name>: { count } } }`, made
  by `offer()` from the type's frames and ports (a library body, or a release's frozen sections). Without it frames and
  ports are not checked. For a type it cannot answer for, the app reports the unknown type: the package checks no frame
  or port of it.
- `compose(parent, child)` and its inverse `relative` do the arithmetic. Turns add up and are never wrapped; a parent at
  z = 0 keeps the child's z as it is.
- A document's connection end names a **socket**: `<port>` when the port has one place, `<port>#<k>` exactly when it has
  more, k from 1 written plainly (no sign, no leading zero, no decimals): one spelling per socket (`socket`). A
  composite's connection above names a bare port. `ends(tree, connections, offerOf)` reports `bad-shape` (connections
  not a table), `bad-connection`, `no-part`, `no-port` (an untyped part has none) and `bad-socket`.

Leitbild's documents do not use it yet; adopting it converts Leitbild's yaw from radians and nests its hosts, a store
conversion of its own.

## What a component offers a scene

A **scene** (`src/scene.ts`) holds **things**: each is a component by name, with a place and settings. It may set what the
component offers and nothing else; anything else is a fault. A joint that is not locked is offered by itself, under its
frame's name and within its property's limits; so is a locked one whose joint says `assumed = true` (the joint is an
assumption, not seen on the thing, and so is its lock). The rest is named in `[offers]`:

```toml
[offers]
height = { property = "height", label = "Height" }            # a property, within its limits; allowed may narrow them
finish = { values = ["light", "dark"], label = "Finish" }     # one of these
outline = { count = 2, list = true, label = "Corners" }       # a list of pairs of numbers
walls = { holds = "thing", list = true, label = "Its walls" } # things of the scene, each { to = "wall-1" }
```

`holds` is one of number, text, truth, thing, component (its name) and table. A table is read and checked by the plugin whose word it is; use one
only when the plain kinds do not do. A plugin may add words of its own to a component (a side, a lamp); one word has one owner.

A pointer may name a **view** of the thing it points at (`{ to = "desk-a", view = "S_screen" }`): one of its component's frames.
A component whose views are another program's says `views = "open"` beside its label (another scene, a web page: what a
screen shows of it is a view of that scene or page), and a pointer may then name any view of it. A type based on it is open
too. Another word there opens nothing, and the check says so.

A program reads its components one way: `answers(read([roots]), plugins)` (`src/answers.ts`) gives what a scene is checked
with (`faults`) and brought to today with (`today`). A plugin adds its words to a component's settings and owns conditions
of a scene, each written as a setting is; it judges a thing's settings taken together, says what a thing, or the plugin
itself, can be told, and names the roles of the components whose things a person may play (a crew that commands units: a
scene's role plays it as it plays another role). It is asked by a component's name and by its roles, its bases' included.
A word two say, and a plugin named twice, are faults in the answers' `findings`. Which scenes there are is the program's own, beside these answers.

A thing's settings in force are its own and its kept settings' over what its component's library gives (`values`: the
value of each setting that names a property). `inForce(scene, thing, answers)` is the one way to have them: the check hands
them to the plugins' `whole`, and a program makes its things from them, so no plugin reads the library for a value. A value
the library cannot give (contested, out of its limits, in another unit) is left out, and the scene is refused with its
sentence (`library-fault`), so nothing is judged or made from values that are not all there.

A scene names what a component offers and holds no copy of it, so it follows the library. Whoever gives a component, a property,
a frame or a port a new name writes the old one under `was`; `today` (`src/today.ts`) then puts the new name into every scene
that says the old one, and sets a number beyond a new limit to the limit. A name taken away without `was` is a fault in every
scene that uses it. A property that gets another unit gets a new name as well, without `was`: the old number means something else.

## Shared components

`src/common` is a root of its own: the components both apps use, each described once (`read([COMMON, ...])`). Both apps read
it here; a fact is changed here, with what uses it. An app adds what is its own
beside it: a plant, a 3-D shape, a job and a simulation each name the component and keep their own list of the facts they
need. The component never lists its uses, so a new fact for one of them changes nothing for the others.

- Its name is the real thing's, as somebody from the trade would say it (`coolant-pump-motor`, `medium-voltage-breaker`). Never a general word that
  another machine's part would want too (`motor`), and never the name of a type a plant simulation already has (`steam-generator`, `battery`):
  Synergon lists those beside it and refuses a name that is there twice. A part inside a machine keeps its short name (`motor = { is = "./motor" }`).
- Every value has a `label`, a plain name a person reads. A value nobody publishes is declared and left unset.
- `function` says in a sentence or two what the thing does (label "What it does"): Synergon's page shows it under the name, of the
  machine and of each part. A machine may add `how-it-works` and warnings as texts of their own, each with a label.
- **A part of a machine is a component of its own only when two machines, or a machine and a scene, use it.** Otherwise it is a local type
  inside its machine, however many facts it has: one thing, one place, seen once. (Twelve parts older than this rule, from
  `coolant-pump-motor` to `diesel-injector`, still have a folder each; Synergon's gallery shows them inside their machine only.)
- `machine-part` is one thing a person names, handles or looks at. Each part of a machine is a local type of it
  (`[types.spool-piece] is = "machine-part"`), named under `[parts]`. `off-first` lists the parts beside it that must be off
  before it can come out; a part that is a component of its own (a motor, its seals) gets it the same way, from the
  machine it stands in. `mass` is the mass of one piece and `count` how many there are; what they weigh together is worked out by whoever needs it.
  `density` is stated where the part is not of steel. `material` names what it is made of. `removable` says whether it can be taken out on site,
  `leaves-open = true` that taking it out leaves an opening, `holds-pressure = true` that it holds back pressure until that is let off. `daily-check` says in a sentence or two what is looked at on it every day, and when not to start. `before-lifting` and `before-refitting` list what must be so first, each a short sentence, in the order in
  which they have to come true; `before-running` and `over-before-running` do the same for the whole machine. A machine may state further lists of the kind under a name of
  its own (`before-racking`, `before-opening`, `before-power`), for a step of a job that needs the whole list to be true. A job that does the
  work (Synergon's `jobs/`) uses the same sentences, word for word, and is checked against them and their order.
- `sources` lists what was read, each entry `"[1] <title>, <link>, read"`, or `extract` when only a search engine's extract was seen. The evidence of a
  value of class `document` then begins with the key of its source, `"[1] 650 °F, 343 °C"`; a test refuses one without. Any other evidence may name a key too.
- A curve is one list of points and one list of values for each line over them, all of one length. Points at even steps: a page draws the values side by side.
- Two statements of one fact (an inertia and the time it gives) are held together by a test, in a file of the component's own (`tests/reactor-coolant-pump.test.ts`); no test lists the components.

## Renames and retired names

A name is an id: rename only with `was`, which lists the earlier names.

```toml
# road-unit/component.toml
label = "Road unit"
was = ["car"]                                   # this type was called "car"
[properties]
mobilisation-time = { value = "60 s", was = ["mobilize-time"] }
[frames.worktop]
pos = [0, 0, 0.72]
was = ["top"]                                   # frames and ports may say it too
```

When roots are read, a use of an old name is read as the new one, once, with a warning that says what to write: an
`is = "car"`, a part's `is = "car"`, and a local type's statement of `mobilize-time`. A name that is no longer used at all
is listed in the root's `library.toml`, `retired = ["old-name"]`. `check` reports an earlier name that is still in use, one
that two types or members both claim (it then has no successor, whatever the order of the files), and a retired name used
again.

## Releases

A release freezes a compiled component: everything its type digest covers (the type, every type it reaches through a base,
a local type or a part, and the units their values are written in, no others), a lock with each of those types' own digest, the checksum of every file a
section names, each property's limits and its unit, the release format, and the one further key its app may give it
(`build`). The formats are one list (`FORMATS` in `src/release.ts`, the one place that says what a release holds); a release
is written in the last, and `open` verifies one of any format on the list, so that a new format leaves every pinned document
readable. Its digest covers all of that, and nothing else: an edit of this
package that changes neither what a release holds nor the format changes no release. A component with an error, or that
reaches a type with one, is not
released. A document that uses a release holds a pin, `{ id, digest }`; `open` verifies a pin against the stored record
(the id, the digest, the record and the lock) and never trusts it. Where releases are kept is the app's affair.

A scene is not brought to a newer release by hand: it is read with the library of today ("What a component offers a scene").

What an app has installed is its releases: `read(roots, releases)` reads each as a component of its own under the
release's id, the component's name with an edition after "@" when it has one (`seat`, `seat@2`), as it was frozen
(`src/installed.ts`). A thing of a scene names the release it is (`is = "seat@2"`) and is offered what that release
offers. A release takes the place of a component of its name in the roots (what is installed is what was released); a type
it reaches is shared with the library when the library holds it as frozen, and is read from the release otherwise. A
release is not read, and a finding says why, when its id is not a release's, when two releases have one id (the first is
read), or when it froze a type or a unit otherwise than the library holds it. A release freezes what a type offers
(`[offers]`) and whether its views are open with the rest, so a component read from a release offers what the library's
copy offers.

```
bun cli.ts release desk-station --lib core     # its digest, its lock and its files; refused on an error
```

## Checking

Run these in a terminal; `--lib` names a library root, and may be given more than once.

```
bun cli.ts check ambulance --lib core                         # one sentence per fault, each says what to write
bun cli.ts check exercise-a --complete --lib core --lib exercises   # also: every required value, here and in each use, is stated
bun cli.ts show exercise-a/ambulance-here --lib core --lib exercises   # the plain page
bun cli.ts resolve exercise-a/ambulance-here mobilize-time --lib core --lib exercises   # the value in force and every statement behind it
```

`check` also reports a value a type inherits but cannot use: contested, outside limits, or in a wrong unit. A measured
value outside its own limits is a warning, since the measurement may be right and the limits wrong; everything else
that cannot be used is an error. `evidence`
is a text that says where values come from; it may not be empty. A property name begins with a letter or
digit, then letters, digits, dots, hyphens or underscores; a name with a dot is quoted in TOML
(`"desk.height" = "0.77 m"`). Names of components, types, frames, ports and shapes take no dots.

The page lists each value, its unit, how it is known and the file that states it, with its limits (an angle also in
degrees) and notes (values not in force, flags) on the lines below; then a line counting the weak spots among the values
in force, one counting the values that cannot be used, a line for the frames, each port, each shape and what is
carried, and a line each for the parts and the connections. `check` also counts what is carried.
