# What every view of a session needs

`@leitbild/view` stands on `@leitbild/scenario` alone, and draws nothing: a page, a text and a page of another site use the same. One thing that
is the same on every page is drawn, and lies apart under `@leitbild/view/set-up`: the panel "Set up controls".

```ts
import { createClient, ofThisProgram, overTheNet } from '@leitbild/view'
const client = createClient({ transport: overTheNet(address, proof), ...ofThisProgram }), session = client.session(name)
```

- **One look held open**: `session.watch(role, told)`. It holds `components` by full name, `lines`, `time` and `faults` as they are now, and
  calls `told` with what came, went and changed. `is` says `open`, `broken` (it opens itself again) or `over` (the role is gone; see `why`).
  Each component held says `where` it is. The server says it of the component looked at alone; the rest is worked out here.
- **A request**: `session.request(role, component, action, sent)`. It goes with a name of its own, so that it is carried out once
  however often it is sent. `role` is undefined for `take`, for `leave` of a role of one's own, and for `end`.
- **A request held open**: `session.hold(role, component, action, sent, told)`, while a hand is on something. `change(sent)` sends other data,
  `close()` ends it with the last. All of them share one socket. It is not taken up again by itself when the way is lost.
- **An answer** is `done`, or it says `why` and what to do `instead`: `saidBy(answer)` gives both as sentences.

**What a key is for** (`src/levers.ts`, `src/hand.ts`): a definition says which lever works each thing (`lever`), a list in `input/` which key and which stick
works each lever, and one's own keys come before ours.

- `worksOf` names everything that can be done ("do stone-work: dig"), `reachOf` says what a control is for, `helpOf` which controls do each thing.
- **In hand** is a machine, a view, or a machine with the view `beside` it. The machine is asked first on every control. Beside it a view has only the
  words that look (`OF_VIEWS`) and what somebody gave a key of their own; alone it has everything.
- **One's own keys** (`ownKeys`) are kept in the browser as the same kind of list, `for` one kind of thing. The list only grows in form: what a page
  cannot read it leaves and keeps, and a name that is kept is never given another meaning.
- A button of a device that no list names is called by the device's numbers and its place: `1234:abcd button 7`. What is down when a page comes to the
  front, or when something else is taken in hand, moves nothing until it was let go.
- **The eye of a view** is worked like a machine: `eyeInHand(can)` is what a view says it can do, of the movements in `input/eye.json`, and `eyeWorks` tells
  the page, picture by picture, how far each is held (`steers`) and what was pressed. The page moves its own camera, and nothing is sent. Alone a view has the keys of
  `input/view.json` before those of every machine.
- `openSetUp({ page, hand, called, own, names })` opens the panel: what does what, and the devices, live. It sends nothing, so it needs no session.
- **A checklist** (`src/checklist.ts`, apart under `@leitbild/view/checklist`): the lists a component states of itself (each property named `before-…` that is a
  list of sentences), closed until somebody opens one, joined with the keys of the levers a line asks for or separate. Which lines ask for a lever
  lies in `input/wheel-loader-lines.json`, under the word for the lever. It moves nothing by itself and keeps nobody from anything. A line is ticked by hand,
  unless the machine knows all that it says (`ticks` in `input/wheel-loader-checks.json`, compared by `isSo` of `@leitbild/scenario`): then it is ticked for as
  long as it is so. What is not known is never ticked by itself. `shows` there is what stands beside a line that the machine knows only in part. The page says how
  a variable stands (`standsOf`) and calls `stands()` when one may have changed.
- **As a file** (`src/own-file.ts`): the panel saves one's own keys, the mouse and the names of one's devices to a file, and loads one. Every page of both sites
  writes and reads the same one. A file is taken whole or not at all: what does not fit is said by its place. What it has for a kind of thing takes the place of
  all one had for it, and what it does not name stays. Undo takes the whole file back.

`proof` says who the agent is (`src/over-the-net.ts`):

- **Left out**: a page at the server's own address. The browser sends its cookie by itself.
- **A text**: a program. It goes as the header `authorization: Bearer <proof>` with each message, and when a socket is opened.
- **A function**: a page of another site, which keeps its proof itself. It is asked for each message and each socket. With a message the proof
  is the same header; on a socket, where a browser sends no headers, it is the first text, `Bearer <proof>`, before any message. The server
  answers that text only to refuse it. While the function gives undefined, nothing is sent.

`letIn(address, pageIn(window))` (`src/letting-in.ts`) asks `POST /letting-in` for a page and finds out which of the two it is. It gives the
name, and `held` where the page holds a proof: `overTheNet(address, held?.proof)` sends it, `renewing(transport, held)` has it renewed where it
is refused, and `askingWith(held)` does both for what a page asks beside the messages. It is renewed in time by itself. In a frame of a page
of the server, it is that page that gives it: a proof of the same person.

`asksInside(window)` (`src/inside.ts`) is for a view in a frame of a page of the server that can show the picture from inside a vehicle beside it: the
view asks that page for it. Undefined where the page around it did not say in the view's address that it can.

`untilAnswered(ask, { wait, away, isOver })` (`src/answered.ts`) is for what a page does first: while nobody answers, or the server refuses with
`because: "server"`, it is asked again after 2, 4, 8 and then every 15 seconds. `away` is told, so that the page says `AWAY` meanwhile.

`screenIn(window, session, rests)` (`src/screen.ts`) is for a view that another site shows on a screen: it says there how the view is, and hears
when nobody looks. `client.rest()` then tells the views nothing and after half a minute closes the looks; `client.wake()` opens them again.
