# The Norway page as a view of a session

The page takes a role in a session of the scenario model, holds a look open and draws what that tells, on its own ground
with its own houses. The engine on the server alone decides where everything is. What the role is for decides the way of getting about:

- **"Drive (session)"**, from a cab: the "3d" visual of the component the role is in names an action for hands. What the hands do goes to the
  session as one request held open.
  A machine whose engine tells how it is tilted and where its arms, body and wheels are (the quarry's wheel loader and tipper truck) names
  `pitch` and `roll` and each joint under `shows` of its visual (`visual.ts`): the page puts it as told, so far above its own ground as the
  place's `up` says, and moves each joint of its body by the number told under the name the card of the shared component moves it by. `middle`
  says how far ahead of its place the middle of its size lies. The hands go under the names its action takes (`hands`). Where it also names a
  `brake` there, the stop key held is that brake full on with no `go` (`visual.ts`, `askedOf`); a vehicle whose visual names none is asked nothing
  by the key. Each action of a
  component in it that the look says may be requested, and that takes nothing and tells no more than a sentence (dig and empty), gets a key
  under its name, G and H; what that component says in a sentence is shown when it changes.
- **"Ride (session)"**, for a role that only sees: the eye goes along with one component that is drawn, behind it or from where somebody would sit
  in it, and nothing is requested. N goes along with the next one: switching the view is choosing a component. A role whose own visual follows
  `opens` (a supervisor, a desk) begins above the point that says: from the south, as far south of it as it is high (`up`), looking down at it at
  half a right angle with north at the top, as the model's own 3D view does. Where the point says `down`, it looks down so many degrees: 90 straight
  down, for a desk that watches the streets of a town, which the houses hide from a slant. A picture narrower than it is high, a pane, is taken from so much
  farther that as much lies in it from side to side. The eye stays there: nobody walks, no vehicle is chosen, and the slider and the wheel go nearer
  and farther (`overlooking` in `along.ts`). N goes along with each component in turn and then back up. Where that point says a `turn` too, somebody stands there, that high over the ground, and looks about: one
  ashore who watches a ferry come in. Where the visual of a component says a `seat`, the eye on board is there, and a role inside it begins there; one
  that goes stern first (`astern`) is seen from the seat at its other end.
  Where the visual of a component shows where that goes (`goes to`), the page's tall mark stands at the place with how far it is still; so it does
  for whoever drives it. Where the place says `within` (metres) and `there` (words) too, the mark says those words to whoever is as near as that
  ("Tip here").
- **"Ride the line"**, in a train, from its cab or a seat: the train's visual follows a sight, and a component in it tells how the track lies. The
  page's own line, trains and lamps draw them (`../course.ts`, `../bodies.ts`). Where the train's visual binds a hand that stays where it is put to an action
  (`"hands": {"handle": …}`) and the role may request it (its cab), the handle is in the person's hands: W and S a step for each press; held, they
  stop at 0 and one step before either end, so the last step (the emergency brake) is a press of its own. Each action of the train that takes
  nothing has a key (G, H, J). The two screens in the cab are laid out from what the visual follows (`screens.ts`), and what the train's devices say
  stands over the picture, for a seat too (`in-hand.ts`).
- **In a train the picture says whether the session's time stands or no word of it comes** (`hears.ts`). By listening alone the two are the same: a
  session whose time stands tells nothing, and neither does a line that is dead. So the page looks at "/" once nothing later was told for a second,
  and again every four seconds while it stays quiet. "The session is paused." stands there only while the look is open and the last answer said
  so, of the very time the look told last; no answer within three seconds, or a look that is broken, ends it at once. A look that is broken or over
  says so in its own words.

**The ground of a session.** A component whose "3d" visual names a `file` with its `checksum`, and no body, is a ground (the quarry's). The page
asks its own site for the file of that checksum (`session-grounds/<checksum>.json`, a place as an engine reads it, which a release holds and the lab's program
serves) and lays the ground out from it with the design site's own law of loose ground: it begins to the unit as the engine's began. A component
whose visual follows `heights` is a part of that ground where stone lies otherwise since: 16 by 16 squares from the part's place on, the depth of
loose stone in metres. Laid over the file's ground they are the ground as it lies now, the same for everybody who looks; the stone is drawn as
the page draws the stone of a place that is worked in, and a machine that tells how far it is above the ground stands on the stone's top. Where
this site has no file of that checksum the stone is not drawn, and the page says so.

**What components say.** A component whose visual follows a variable under `said` says a sentence (what a digging came to, what a task came to).
The page shows it for some seconds when it changes: of every component the role sees, under the label of the component of the scenario it is in;
what speaks inside the machine the page sits in speaks without a name.

**What is heard.** A component whose definition has a visual of the sort `sound` that names voices is heard (`hearing.ts`): its engine, its wheels on
loose ground, tyres that slip, stone that moves, blows, the horn and the signal for going back. The voices are those of the machines' own pages
(`../../../viewer/src/drive-sound.ts`), each following the variable that visual names for it (`visual.ts`, `soundOf`, with the units). Whoever drives a
machine, or sits in it, hears it as its driver does; every other one is heard from its own side and the more faintly the farther off it is, until it is
gone at `far` metres; from above so too. The four loudest are heard at once. While the session's time stands all is silent, and so it is in a session
that runs so slowly that more than 0.6 s pass between two steps of its engine. The bar has a switch, "Sound", on the key M, remembered as on the machines'
own pages. A browser lets a page sound only after a press on it; in another page's frame that press has to be in the frame, unless the frame allows
`autoplay`.

**In a release** the page of a session is `session.html` beside the visitor's page (`../release.ts` builds it from `page.ts` here): the same
ground, houses and ways of getting about, and nothing of the places' own programs. Its address names the session:
`/worlds/norway/session.html?session=<its name>&role=<a role>`, and `&component=<a component>` to go along with one; without a session it says so
and shows nothing. With `&framed` it is the page for another page's frame (`in-frame.ts`): a pane beside that page's own view. Its bar then holds
the session's own way of getting about alone, with nobody else to be (no Walk, Drive, Fly) and no other place to go to, and the name of the
place is left out. What the pane shows comes from the session. **The agent in the frame is the person at the page round it:** where the sessions lie on
another site than this page, it asks the page right round it, at that site's own addresses alone (`askedAt` in `../public.json`: leitbild.ai and
leitbild.app, by name), for a proof of that person (`{ asks: "proof" }`, answered
with `{ proof, name, until }`; the Host's scenario page gives one to a frame it holds), keeps it in the page alone and never in the browser's
store, and asks anew before it ends and when it is refused. So it takes the very role the person holds, a cab for one too. With no answer it
says so and is let in by nobody: it never comes as another visitor. And it never gives a role back (`leave`), since the role is the person's
at the page round it as well. It is told in `window.PUBLIC` where its files lie, and under `sessions` which site lets agents in and takes their messages
(`sessions` in `../public.json`): another site than its own, so it asks to be let in from elsewhere, keeps the proof it is given in this
browser, and sends it with every message (`line.ts`). That site must name this one among the sites that may come. The release writes the file of
each place that is worked in, as an engine reads it, to `session-grounds/<checksum>.json`. The visitor's page (`index.html`) includes nothing of
this folder.

| File | Does |
|---|---|
| `page.ts` | the page's script: the files it is told, the session and role its address names, the way of getting about for that role |
| `line.ts` | the four messages over HTTP and sockets, what a look that stays open has told, one request held open |
| `join.ts` | lets the agent in, starts a session or goes to the one named, takes a role, looks what it is for (hands, a line, a ride) and where to go |
| `place.ts` | a place told in degrees, as metres on the national grid |
| `visual.ts` | what a "3d" visual of a definition lets the page draw: a body, the variables the picture follows, the action for hands |
| `between.ts` | which moment of the session's time is drawn now |
| `way.ts` | driving: its own vehicle, the others, the eye, the hands |
| `shapes.ts` | the others that are no plain cars: the body a visual names, or a box of its size |
| `words.ts` | what a look tells, moment by moment, and the two moments a picture lies between |
| `ground.ts` | the loose stone of a session's ground: laid out from the place's file, the parts told laid over it, drawn, and stood on |
| `sayings.ts` | what components say in a sentence, when it changes |
| `hearing.ts` | what is heard of the machines: who, how loud and from which side; the switch |
| `along.ts` | riding along: the eye goes with one component, and N chooses the next |
| `on-line.ts` | in a train: the stretch of track told, the sight, more track in time |
| `hears.ts` | whether the session's time runs, stands, or no word of it comes, and what the picture of a train then says |
| `in-hand.ts` | a train's handle in a person's hands, and what its devices say |
| `screens.ts` | the two screens before a train's driver, laid out from what its visual follows |
| `../lab/session/` | the lab's page: this page with the lab's commands, and the program that serves it and passes its messages on |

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
  running, and the train until whoever has its cab moves its handle: `&role=/train-8101/cab` drives it from here.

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
  library's ("emergency/police-patrol-car" is its `police-patrol-car`). One the library has not, and anything longer, wider or higher than a car that names none
  (`isBody`: 7 m, 2.1 m, 2 m), is a box of its size in its colour, as in the model's own view, also when somebody rides along with it: a unit
  of the dispatch that says no body is such a box, not a car. A car that names none is one of this page's plain cars, and where it is the page's
  own vehicle, the page's usual one: the library has no plain passenger car yet. At most twelve bodies at once.
- **What has no ground under it yet is laid when the ground has come.** A session whose time stands says one word, and the ground far from the eye
  is built after it: `shapes.ts` asks again in every picture for whatever has no ground yet, so it is drawn without another word. Until then the eye
  of a role that goes along (`along.ts`) waits 250 m over the component's place, above the land as it is drawn from afar, and says "Coming to …";
  it is never put at the height of the sea, under the ground.
- **A view that opens from higher than this page can show begins with a vehicle.** A role says where its view opens, for a map as well (8 km and
  more). From more than 900 m (`HIGHEST`) the page shows haze, so there it begins with the first component and comes to the view from above, at
  900 m, after the last. The next one is chosen among those with a body of their own first, then the plain boxes and the cars, each by name.
- **A release tells the page where its files lie, and the page hands all of it on** (`told.ts`), but the site of the sessions: so too the files of
  the places with things of their own, under the names the release gave them.
- **A vessel lies in the water, on no ground.** A component whose "3d" visual shows its draught (`"shows": {"draught": "draught"}`) is laid at the
  water's surface (0 m above the sea: the page knows no other water), level, and is drawn at once, also where no ground is built. The library's
  body of a vessel has its floor at the waterline it was built for, so it lies at the water; a box has its floor at its keel, its draught under
  it (`lyingIn` in `visual.ts`). One whose visual shows no draught lies on the ground under it, which at sea is the bed of the sea. The page
  does not sink a body deeper where the definition says another draught than the body was built for.
- **A definition's own visuals stand in place of its parent's.** What a definition says for one sort of view replaces all that the definition it is
  of says for that sort (`line.ts`, `visualsOver`), as the model has it: a site of the dispatch says an empty "3d" and is not drawn, though it is
  of a unit that is. A sort it does not name is its parent's.
- **One that flies is drawn as high as its place says.** A component whose visual follows no tilt is laid on the ground under the middle of its size;
  where its place tells `up`, it is drawn so many metres above that, level (`shapes.ts`). Nothing is taken for flying by its kind.
- **A type somebody kept is asked for through the session.** The server shows what was kept for fewer (`agent/…`) only to those it was kept for, and to whoever
  is in a session that has it. So `line.ts` names the session with such a question, and with no other. Leitbild's server knows that since `becc4cea8`; an earlier
  one refuses the whole message, so this page goes live only after a release of Leitbild with that commit in it.
- **A session that stands is drawn too.** The visuals of a definition are asked for when a component of it is first told. In a session whose time
  stands the one answer comes before them and none follows: when they come, the page reads what the look holds again, for the same moment
  (`words.ts`, `way.ts`: `hear(true)`), and tells nothing new of the time.
- **Lamps are lit as the engine says.** Where a visual follows `lamps`, a list of the names lit (head, brake, reverse, left, right, blue), a body
  of the library lights its parts of those names; the indicators blink (`shining`) and the two halves of the blue lights flash in turn, which is
  the page's doing. A body without a part of a name lights nothing for it, a box and a plain car light nothing at all. Where a visual follows no
  lamps the page lights the brakes of one that slows, as before.
- **The plain cars stand on the ground**, also where the editions are the same: the page's own vehicle and every body drawn by itself are laid on
  their roads.
- **A ride from a desk is told the whole session.** A look held open tells everything in what the role sees, however far in, so a desk that sees
  everything is told every car ten times a second. The page draws them all; it does not ask for less.
- **A train seen from the road is one stiff body** (`shapes.ts`); only from a role in a train is the line drawn with its trains as they bend.
- **Ground that is built does not learn of more track.** The first stretch of a line is asked before the first picture and the ground is built
  with it. A stretch that comes later (`on-line.ts`) is drawn with its rails, masts and trains, on the ground as it was.
- **In a train the page drives by the handle and a few keys.** Messages to the dispatcher, the timetable and the horn are on the cab's panel, another
  view. Its doors, the people who wait and the sound follow what the sight says. From behind the train the screens of its cab are not in sight:
  what its devices say stands over the picture, how fast it goes does not. The hour a train is due at its next station is written in the session's own
  day and zone, which one look at "/" tells (when the page opens, when the time goes back, and once a minute).
- **The stone in a bucket, in a truck's body and in the air is the page's own picture** (`carried.ts`). A machine says how full it is (`full`,
  0 to 1) and how much falls from it (`falls`, kg a second), by the names its "3d" visual shows them under; it says no stone. The page lays its
  own heap into the bucket (as steep as stone lies at the bucket's tilt, as on the loader's own page) or the tipping body (a low heap, highest in
  the middle), where the body's card of the library says that part is, and lets its own stones fall from the lowest edge while `falls` is above 0.
  In a tipping body that rises past the slope the card says the stone holds (`repose`), the heap runs to the tail: the same amount lies as a wedge
  against it and the front of the floor goes bare (`slidIn`); how much is left is still what the machine says. What has run to the tail stays
  there when the body comes down, until stone comes into the body again (`slidAt`).
  A body whose card says neither part is drawn without. How the load really lies in a truck is not told, so every viewer sees the same amount
  and not the same heap; what lies on the ground is drawn as told, for everybody alike.
- **Stone that falls ends on the ground, on the loose stone there, or 1.4 m up where another machine stands under it.** The page does not know
  the other machine's shape: over a truck the stones stop at about the height of its floor.
- **The ground is as new as the last answer, the machines a little older.** A part of the ground is laid as soon as it is told; a machine is
  drawn a tenth of a second behind, between two answers. Where a bucket cuts into the heap the two can be a hand's breadth apart for a moment.
- **A look held open at everything is told a quarry's ground with the rest**: about 30 to 80 thousand signs a second while stone moves. The page
  does not ask for less yet. A machine that moves is told as one component: a look says `where` only of the component looked at, and the page
  works out where each one inside is (`allIn` in `line.ts`), by the same sum as the session.
- **A metre counted by the session is not quite a metre of the page's grid.** The session counts a degree of longitude on a ball; at 59 degrees
  north that is a quarter of a hundredth short. What is put some metres inside a machine is a centimetre off at most; what an engine tells in
  degrees (a machine, a part of the ground) is where it says.
- **Of a machine's levers the page holds those its visual names**: `wheel` and `go`, the brake, and under `more` the levers of its own, two at the
  most, on O and L, U and I (a quarry's loader raises and tips its bucket, the truck its body). Its switches are not in the picture.
- **The eye is this page's own** (behind the vehicle, or the seat its visual or the library's body says), not what the cab's visual says.
- **This page holds its own files** for the messages (`line.ts` follows World's), because the design site may not import the package they will lie
  in yet. A change to the messages has to be made in both places until then.
