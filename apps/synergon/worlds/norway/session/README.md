# The Norway page as a view of a session

A first step, in the drive lab only: one more way of getting about, "Drive (session)". The page takes the cab of a vehicle in a session of the
scenario model, holds a look open and draws what that tells, on its own ground with its own houses. What the hands do goes to the session as one
request held open. The engine on the server alone decides where the vehicle is. The released page includes nothing of this folder yet.

| File | Does |
|---|---|
| `line.ts` | the four messages over HTTP and sockets, what a look that stays open has told, one request held open |
| `join.ts` | lets the agent in, starts a session or goes to the one named, takes a cab, looks where its vehicle is |
| `place.ts` | a place told in degrees, as metres on the national grid |
| `visual.ts` | what a "3d" visual of a definition lets the page draw: a body, the variables the picture follows, the action for hands |
| `between.ts` | which moment of the session's time is drawn now |
| `way.ts` | the way itself: its own vehicle, the others, the eye, the hands |
| `../lab/session/` | the lab's page with this way, and the program that serves it and passes its messages on |

## Try it on one computer

From the repository's folder, each in a terminal of its own; the two keys are made once with `bun apps/leitbild/src/letting-in/make-keys.ts` and
given to the two programs in their environment, never written into the repository:

```
bun apps/world/src/session-server/main.ts --data <a folder> --port 4573 --definitions apps/world/src/views/3d/definitions
bun apps/leitbild/src/letting-in/local-host.ts --port 4574 --to http://127.0.0.1:4573/messages
cd apps/synergon && bun worlds/norway/lab/session/serve.ts --port 4570 --inner 4571 --to http://127.0.0.1:4574
```

Then open `http://127.0.0.1:4570/?scenario=halden-drive`. The page starts a session, takes the first cab that is free and goes to where the session
says its vehicle is. The address then names the session and the role (`?session=…&role=…`), so loading it again goes back to them. A second browser with the same
`?session=` takes the other cab, and each sees the other drive.

## What it does not do yet

- **The roads are not the same.** The traffic engine reads its own cut of the roads; the page draws the published map edition. A vehicle may stand a
  little beside the drawn road, and it is set on the ground, not on a bridge or in a tunnel. One source of roads for both is the next step.
- **Every vehicle is drawn with this page's bodies**, not with one its definition names; lamps and indicators are not told.
- **The eye is this page's own** (behind the vehicle, or the driver's seat), not what the cab's visual says.
- **This page holds copies** of the forms of the messages, because the design site may not import the app they are written in. A change to the
  messages has to be made in both places until they lie in one package.
