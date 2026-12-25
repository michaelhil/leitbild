# How the tools behave where they do not say so

Read the section of the step you start.

## Facts (step 3)

- How the card weighs a part: with its child nodes that are no parts (pins under a lever); a part with no mass of its own as the sum of
  its child parts. A part split in two (coupling halves) is an assembly node with two child parts. Overlapping shells count twice. The
  message prints whole kilograms, so a small part reads "0".
- A sentence in two parts' lists makes the two lists one order: word them apart ("Nobody under the spring"). Moving where a sentence
  ends can mean rewording it in `H/packages/components`.
- A component used more than once inside another (column sections) is named by its path on the card.
- A label that begins with "The" reads "the the …" in the check's sentences.

## Parameters and shape (steps 5 and 6)

- The part check warns of every decimal and every whole number of three digits or more in `src/`, block comments and crease angles
  included (only 0.5 passes).
- A list converts every element with its one unit: a count or an angle in a list of mm becomes nonsense, so give it a record of its own.
  `fact` on a list parameter needs one fact for each number; a list fact cannot be tied to it.
- A parameter that `[work]` reads is shown on the card as a fact: give it a `label`.
- No cache in component code: the second node and the second build must read their parameters again, or the build is not the same twice.
- `field.ts`: `cell` and `fine` decide what the solids check sees; a coarse grid hides an overlap, and the tolerance must stay below the
  room left round what goes through. `join` of faces in one plane raises a ridge (about k/4), and surfaces stand up to 0.6 mm proud, so a
  part on a casting keeps a clearance (a parameter). Holes need 1 mm play; a feature under two cells meshes jagged, so drill sharp holes
  with `skin.ts`. `limb` is a capsule, not a slot.
- `skin.ts`: `turned` with holes needs a segment count that gives each hole an even number of points. `holedRing` needs the face round
  each hole star-shaped from its centre (few holes on a narrow face: raise that face as a ring of its own). `extrude` with tiny corner
  chamfers crosses itself. `pierced` fails on holes in one exact row: nudge them by a tiny absolute amount, never by a share of the thickness.
- A polygon hole round a round stud has radius r / cos(π / n), or the stud meets its corners.
- `[ways]`: a move of zero is refused; a headed stud blocks a part sliding off it; `ways.ts` looks 2 mm inside every surface, so two
  sheets of 2 mm or less that touch, or a moving face nearer than 3 mm to a field-made one, read as meeting.

## Run and see and reach (step 7)

- Ids of a run's starts and options go into links and must match `[\w./-]+` ("by hand" fails).
- A standing place is tested 3 to 30 cm behind the front of the body and 20 cm to each side, turned to the middle of the points.
  "No room to stand" does not say what is in the way: move the stand to find it.
- A point on a thin rod's axis is hidden by the rod itself.
- In the open the page draws every part, also those off before the work; through an opening, what comes out earlier is gone.
- The part check still passes when a spec loses its `[work]` places: the links check and the job's own test notice. Run both after
  rewriting a spec by script.
