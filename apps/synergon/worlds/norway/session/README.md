# The Norway page as a view of a session

In the drive lab only: the page takes a role in a session of the scenario model, holds a look open and draws what that tells, on its own ground
with its own houses. The engine on the server alone decides where everything is. What the role is for decides the way of getting about:

- **"Drive (session)"**, from a cab: the "3d" visual of the component the role is in names an action for hands. What the hands do goes to the
  session as one request held open.
  A machine whose engine tells how it is tilted and where its arms, body and wheels are (the quarry's wheel loader and tipper truck) names
  `pitch` and `roll` and each joint under `shows` of its visual (`visual.ts`): the page puts it as told, so far above its own ground as the
  place's `up` says, and moves each joint of its body by the number told under the name the card of the shared component moves it by. `middle`
  says how far ahead of its place the middle of its size lies. The hands go under the names its action takes (`hands`). Each action of a
  component in it that the look says may be requested, and that takes nothing and tells no more than a sentence (dig and empty), gets a key
  under its name, G and H; what that component says in a sentence is shown when it changes.
- **"Ride (session)"**, for a role that only sees: the eye goes along with one component that is drawn, behind it or from where somebody would sit
  in it, and nothing is requested. N goes along with the next one: switching the view is choosing a component.
- **"Ride the line"**, in a train, from its cab or a seat: the train's visual follows a sight, and a component in it tells how the track lies. The
  page's own line, trains and lamps draw them (`../course.ts`, `../bodies.ts`). The handle is on the cab's panel, another view.

The released page includes nothing of this folder yet.

| File | Does |
|---|---|
| `line.ts` | the four messages over HTTP and sockets, what a look that stays open has told, one request held open |
| `join.ts` | lets the agent in, starts a session or goes to the one named, takes a role, looks what it is for (hands, a line, a ride) and where to go |
| `place.ts` | a place told in degrees, as metres on the national grid |
| `visual.ts` | what a "3d" visual of a definition lets the page draw: a body, the variables the picture follows, the action for hands |
| `between.ts` | which moment of the session's time is drawn now |
| `way.ts` | driving: its own vehicle, the others, the eye, the hands |
| `shapes.ts` | the others that are no plain cars: the body a visual names, or a box of its size |
| `words.ts` | what a look tells, moment by moment, and the two moments a picture lies between |
| `along.ts` | riding along: the eye goes with one component, and N chooses the next |
| `on-line.ts` | in a train: the stretch of track told, the sight, more track in time |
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

- `&role=/roads/truck/cab` takes that cab and not the first.
- `&role=/desk` only looks on: the page goes along with the first vehicle, `&component=/roads/truck` with that one, and N with the next.
- `?scenario=two-trains-one-track` looks out of train 8101; `&role=/train-8101/seat` from a seat. That session stands until its desk sets it
  running, and the train until somebody moves its handle on the cab's panel.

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
- **The plain cars stand on the ground**, also where the editions are the same: the page's own vehicle and every body drawn by itself are laid on
  their roads.
- **A ride from a desk is told the whole session.** A look held open tells everything in what the role sees, however far in, so a desk that sees
  everything is told every car ten times a second. The page draws them all; it does not ask for less.
- **A train seen from the road is one stiff body** (`shapes.ts`); only from a role in a train is the line drawn with its trains as they bend.
- **Ground that is built does not learn of more track.** The first stretch of a line is asked before the first picture and the ground is built
  with it. A stretch that comes later (`on-line.ts`) is drawn with its rails, masts and trains, on the ground as it was.
- **In a train the page only looks.** Its doors, the people who wait and the sound follow what the sight says; the desk screens in the cab are not
  told by the session yet.
- **The quarry's heap is not drawn, nor the stone in a bucket or a truck.** The machines stand and move as the session says, over the place's
  hard floor, which the lab's page lays into the country as the visitor's page does: a loader that digs climbs a heap nobody sees. The ground
  that is dug and tipped, told to every view, is the next step.
- **Of a machine's levers the page holds two**, the ones its visual gives the hands: a quarry's driver goes and turns the simple way, and digs and
  empties by two keys. The other levers and the switches are on the driver's panel, another view.
- **The eye is this page's own** (behind the vehicle, or the driver's seat), not what the cab's visual says.
- **This page holds its own files** for the messages (`line.ts` follows World's), because the design site may not import the package they will lie
  in yet. A change to the messages has to be made in both places until then.
