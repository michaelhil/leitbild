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

## The roads

The traffic engine reads its roads from an edition of the map, square by square, as this page does (`apps/world/src/engines/traffic/roads.ts`). For
each vehicle it tells the road it is on, called as the edition calls it, and the metres along it. The engine's definition names the edition it reads in
its "3d" visual (`roads`: the list's file and checksum).

- Where that is the edition this page draws, the page lays each wheel of its own vehicle on that road: on a bridge's deck, on a tunnel's floor.
- Where it is another edition, the page says so once and sets vehicles on the ground at their place. It decides nothing about a road it cannot know
  to be the same.

Today the engine reads a small edition that lies with its code: the squares round Halden and Moss with their roads alone, cut from the whole edition
by `../lab/session/small-edition.ts`. Its roads are those this page draws there, square for square, so a vehicle drives on the drawn road; its list
is another, so the page sets it on the ground. An engine reads only the bytes of a square of a region's file, so its definition can name the
whole edition as soon as the server of the sessions is given that folder.

## What it does not do yet

- **The engine knows no houses**, and a vehicle that is steered off the road drives where it is steered.
- **Beyond the area of the traffic there are roads, and none of its own cars.** The engine takes the roads of every square a vehicle comes within
  500 metres of, as far as its edition of the map has them: with the small edition some three kilometres from the middle of Halden. Past the
  last road a steered vehicle drives free.
- **A plain car has no body in the library.** A vehicle whose visual names a body, or follows a parameter that a scenario sets for it (`"shows": {"body": "body"}`), is drawn with it (`shapes.ts`): the last part of the name is the
  library's ("emergency/police-patrol-car" is its `police-patrol-car`). One the library has not, and anything longer than a car that names none, is
  a box of its size in its colour, as in the model's own view. A car that names none is one of this page's plain cars, and where it is the page's
  own vehicle, the page's usual one: the library has no plain passenger car yet. At most twelve bodies at once. Lamps and indicators are not told.
- **The other vehicles stand on the ground**, also where the editions are the same: only the page's own vehicle is laid on its road.
- **The eye is this page's own** (behind the vehicle, or the driver's seat), not what the cab's visual says.
- **This page holds its own files** for the messages (`line.ts` follows World's), because the design site may not import the package they will lie
  in yet. A change to the messages has to be made in both places until then.
