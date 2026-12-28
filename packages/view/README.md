# What every view of a session needs

`@leitbild/view` stands on `@leitbild/scenario` alone, and draws nothing: a page, a text and a page of another site use the same.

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
