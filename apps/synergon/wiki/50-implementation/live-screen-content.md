---
title: Live screen content
tldr: Screens of a scene show their built-in pictures until a simulation is started (the panel's Simulation section, or simulation.start), then live app pages (sessions of Leitbild scenes, Fieldwork's cameras, curved monitors included) or any web page; the scene stores what each screen shows, every viewer follows, people operate a screen with Use, and agents use the content.* and simulation.* commands.
status: living
updated: 2027-01-01
tags: [implementation, viewer, server, agents, security, live-content]
---

# Live screen content

## TL;DR

- **Every live screen shows a web page.** Synergon lays the page exactly over the screen and cuts a hole in it so you see the page through it; on a rig's **curved** monitor the page lies flat over the curve, a little larger than its outline, and the curve cuts the hole. Your own apps say how they are doing, so a screen says *Starting…* instead of going blank.
- **The scene stores it** (`content`, beside the lighting): which item, view or page each screen shows. Undo, versions and the live channel apply, and it starts again whenever the scene is opened. The simulation itself runs in its app, as a session of one of its scenes; Synergon stores only a random key from which that session's id is worked out.
- **People** choose a simulation on the object (*Screens*), change one screen on its card (*Shows*, *View*), and operate a screen with *Use*. **Agents** do the same, live, with `simulation.start`, `simulation.stop`, `content.list`, `content.show`, `content.move`, `content.clear`, `content.restart` and `content.set`, and check what the open viewers really show.
- **Screens that face the operator are offered**, the rigs' curved monitors included (step 2). A curved screen shows any page. Panels that face up are not offered.
- **Pictures by default, simulations on demand** (2026-12-05): every scene opens with its built-in pictures; the *Simulation* section starts a session of any app scene (Leitbild's eight, Fieldwork's yard) or joins a running one, placed by a layout, and *Stop* brings the pictures back. No limit on sources, shows or live frames.
- **Safety:** one address check for every frame, a strict frame sandbox, apps only from their configured origins, other sites after one click per site per browser (except a short list of trusted sites), only the listed sites on the public site (YouTube, Vimeo and IFE; Fieldwork is an app), no outbound requests from Synergon's server.

Decision: [D-61](../20-decisions/decision-log.md#d-61). Commands: [remote commands](../80-reference/remote-commands.md#live-screen-content). The contract with a framed page, for app authors: [the screen protocol](screen-protocol.md). Measurements: [what live screens cost](live-screen-cost.md). The design and its reviews are in the working folder of the feature, not published.


## What it is

A **screen** is an `S_` member of a placed asset (a lit surface, [asset contract](../40-method/asset-contract.md)): the operator desk's five displays and its keyboard's touch panel, the wall display, the freestanding display, the rig's monitor and touchscreen. It is addressed as `{part, screen}`, for example `{"part": "desk-a", "screen": "S_big_screen_L"}`.

What a screen can show:

| Kind | What | Example |
|---|---|---|
| App item | one **view** of an **item** from one of this installation's apps; the item runs once, in the app, and all its views show the same **run** | Leitbild's *Off-site power restoration* (`halden-offsite-power-restoration`, a Leitbild scene by its id), views *Dashboard*, *Unit 1 overview*, …, *Map* |
| Web page | any page allowed on this installation; YouTube and Vimeo links become their privacy-enhanced players, muted and looping | a training clip on the wall display |

Whether a screen is **offered** (can show content) comes from the release's own geometry (the model file's position bounds and the posed node frame), not from the manifest's box: flat (thinner than 2 mm) and not facing up (its normal's upward part at most 0.7); whether it is flat (thinner than 2 mm) decides how it is drawn. On the demo scene that offers, among others, the desk's five displays, the wall display, the rig's curved monitor and its touchscreen (it leans back, but its normal is only 0.51 up); the desk's keyboard panel ("faces up") is not offered.

**Distribution.** When an item goes to a whole asset, its views go to the offered screens largest first (two areas within 20 % count as equal), then the operator's left to right, then top to bottom. Views already shown on another asset are skipped, so the same item on a second asset continues with the next views. On the operator desk: the two large displays (left, then right), then the three small ones; the keyboard panel is skipped.

**A view that needs a high screen.** Every frame is 1280 CSS px wide, and its height follows the screen: about 720 on a desk, 540 on the wall displays of LFR-01's control room, 360 on the demo room's wall display. A view may say in `live-apps.json` how high its frame must be for its page to stand whole (`high`): 700 for the overview of a Halden unit, 540 for LFR-01's. When views are spread over screens, a lower screen is passed over for that view and takes the next one that fits; with none of those left it is skipped as `too low`. A screen that is named with its view always gets it, and so does one the layout names.

## What you see and do

**A Leitbild simulation on the operator desk.** In the object list click *Operator desk*. Its panel shows **Screens** first and open, right under *Placement* (in *Show one asset*, at the top of the asset's controls). In *Shows* choose *Leitbild › Off-site power restoration*. The five flat displays say *Starting… (up to 30 s)*, then show the live displays, the most important on the largest screens. A note says "Off-site power restoration on 5 screens of Operator desk" with *Look* (turns the view to the desk) and *Undo*; when the desk's screens face away from the current view, the note says so ("(they face away from this view)"). The note hides by itself after 12 s or at the next edit. The keyboard's touch panel keeps its built-in picture. Under the menu: *Restart* and one status line ("Starting… on 2 of 5 screens", "Live on 5 screens" with a green dot, or the worst state with its action). To give the screens their built-in pictures back, choose *Built-in pictures* in the same menu; there is no separate Remove.

**Screens out of view still start.** A screen that is out of sight, facing away or off the edge still loads its page and goes live; only once the app has said it is live (or ended) is the page told to pause while unseen. So turning to the desk later shows a running simulation, not a fresh wait.

**The map on the wall.** Click the wall display's screen. Its card (titled *Screen*) has *Shows* (*Built-in picture*, the sources already in this scene under *In this scene*, each app's other items, *Web address…*) and, for an app item, *View*. Pick *Map*. A screen card that shows one view of an item with more views offers *Spread over all N screens of <asset>*, which distributes the item over that asset as above.

**Screens in front of each other.** Where two live screens overlap in the picture, the nearer one covers the other, as in the room. The pages lie under the 3D canvas, and a hole in the canvas shows whatever is there; so on every render Synergon stacks the pages as their screens stand in the room (since 2026-12-03; before, the last one added lay on top: [F-36](../60-lessons/failures-and-fixes.md#f-36)). A page without a background of its own is backed by the stage's colour. Screens that cut through each other, or three that cover each other in a ring, have no such order; no scene has them today.

**Operate a screen.** Double-click a live screen (the pointer shows "Double-click to use"), or press *Use* on its card (it is greyed with "Not showing yet" until the page is live; a page that says it cannot be operated is never offered *Use*; Fieldwork's views can be: on a camera, and on the camera wall for the camera clicked, the machine can be taken over and driven as in Fieldwork's console, and the map and the queue pick a machine and offer the console's actions; leaving *Use* hands a taken machine back, held). The view turns square to the screen, the rest of the stage dims, the view tools hide and a bar says "Using Map · Done"; the footer says "Click outside the screen or press Done to leave", and the card's button becomes *Done*. A floating card (the panel collapsed, or popped out) closes once the screen is in use, so you need not close it by hand; a card in the side panel stays. Click faceplates, step procedures, drag and wheel the map. *Done*, a click anywhere outside the screen (it neither selects nor orbits), Esc, or an Esc the page itself did not use turns the view back and gives the keyboard back to Synergon. Nothing about *Use* is saved or seen by others; what you do in the app is shared, as in the app itself. In the operator's-eye view the camera stays where it is: it is the operator's real view. Outside *Use* every page is inert: drag still orbits, the wheel still zooms the room and a click still selects.

**The next participant.** *Operator desk › Screens › Restart*. A note says "Restarted Off-site power restoration. A fresh run starts within 30 s." with *Undo*, and the screens say *Starting…* while Leitbild prepares the fresh run, so press it before the participant sits down. *Undo* brings the earlier run back.

**Returning.** Open the scene: the screens say *Starting…* and then show the same run where it was left. While nobody watches (every screen of the run resting or closed) Leitbild holds the run's clock, so it has not played on meanwhile. A run lasts until *Restart*, or until the app removes it: how long an unwatched run is kept is the app's own rule (Leitbild: hours).

**Any web page.** *Shows › Web address…*, paste the link, *Load*. Without a chosen screen it goes to the asset's largest screen, and a note says which ("YouTube video on Large display, left", with *Undo*). A page you add yourself loads at once in your browser, and so does a page from a **trusted site** (today `ife.no`) in every browser. For any other site, in anyone else's browser and for pages an agent adds, the screen first shows its name (for example *YouTube video*) with "Select it, then press Show", and the screen's card says *Content from www.youtube-nocookie.com* with **Show**: one click per site per browser, remembered for every scene of this installation. Pages are named for people: *YouTube video*, *Vimeo video*, or the host without "www.".

**Status plates.** A screen whose content is not showing shows a plate, never something else. Plates are neutral white on dark, never tinted by the screen or the selection:

| What happened | On the screen | Status line and action on the card |
|---|---|---|
| The page has not said "live" yet | *Starting… (up to 30 s)* for an app item, *Starting…* for a page | *Starting…* |
| Showing | the page itself | *Live* (green dot) |
| The page has been reconnecting for 2 s (it said "waiting"; a shorter wait changes nothing) | the item's name and view, and *Reconnecting…* | *Reconnecting on 2 of 16 screens* (not counted as live) |
| No greeting from an app page in 30 s, or a plain page not loaded in 20 s | *Not answering* | *Not answering* · *Retry* |
| The app refused the view (busy, full, a part it cannot show in a frame) | *This view could not start.* | the same · *Retry* (reloads the screen), and *Restart* on the screen's card |
| The app reports the run ended | *The scenario has ended.* (the app's words) | the same · *Restart* |
| A site not yet accepted in this browser | the page's name and "Select it, then press Show" | *Content from <host>* · *Show* |
| Not allowed on this installation (for example an imported address) | *Not allowed here* | *Not allowed here* |
| More than 16 live screens | the item's name, dimmed | — |

When the app adds its own reason (Leitbild's refusal of its map in a foreign frame, for example), it appears as a small second line only if it reads as a plain sentence; error codes, addresses and stack text are never shown. Any page that greets is treated by what it says, not by how the scene stores it: a page of a trusted site that reports its state gets the same plates, and its refusal is shown.

**Your own switch.** *Settings › Live screen content* ("In this browser only. Off shows the built-in pictures.") turns it off for you alone; the status lines then say "Live screen content is off for this browser (Settings).". It starts on in a computer's or a tablet's browser and **off on a phone** (a touch-only device whose screen is under 600 CSS px on its shorter side), where the hint adds "A phone starts with it off: the live pages need more memory than a phone gives a page." From 2026-12-01 to 2026-12-02 phones started with it on, at the owner's request, and the demo then made an iPhone's Safari end and reload the page until it gave up ([phones](#phones)). Ticking the switch on a phone is allowed; the crash guard below catches what follows. When Synergon is itself shown inside another site's frame, *Show* and *Use* are hidden.

**Save picture.** With live screens in view, *Save picture* asks Chrome or Edge once to share this tab and saves the picture as you see it. Where that is not possible, the live screens appear as labelled plates ("<item> · <view>") and the note says "Live screens are shown as labels. Use your system's screenshot to include them."

## Curved screens

The rigs' monitors are curved (a 49-inch 1800R sheet bends almost 10 cm out of a flat plane). Since 2026-12-05 they show the real page like every other screen: the frame lies flat on the plane of the curve's chord (the front face of the sheet's box), the page is laid out at the curve's own width and height, and the frame is enlarged in 1 % steps (at most 1.5 times, `FRAMES.curvedGrowMax`) until its outline holds the whole curve as the camera sees it. The curved mesh cuts the hole, so the page shows exactly where the curve is and is hidden where the seat or the operator stands before it; seen at an angle, the page's outer edges fall outside the curve's outline and are cut off a little. *Use* turns the view square to the sheet as on a flat screen. A page sent to a whole rig without a named screen still goes to its largest flat screen, the touchscreen.

**Before: pictures (2026-11-28 to 2026-12-05).** A page that could send pictures of itself (`ready {pixels: true}`; Fieldwork's views did) was drawn into the screen's own material from `ImageBitmap`s, 10 a second while in sight, so it followed the curve, was lit like a built-in picture and appeared in saved pictures; any other page showed the plate *This page cannot be shown on a curved screen* there (`seen`: `flat_only`). From 2026-12-03 those picture screens were redrawn alone, two draw calls over the kept picture instead of the whole scene's 458, proved pixel-identical to a whole render in Chrome and WebKit. The owner then asked for real pages everywhere (Fieldwork became an app whose views load as live frames), so the picture path, about 760 lines with its page *Pictures drawn alone*, was removed; Synergon now ignores `pixels` and `frame` messages. The measurements of that time are in the history of this page and of [what live screens cost](live-screen-cost.md).

## What it costs, and when screens rest

The measurements have a page of their own: [what live screens cost](live-screen-cost.md). In short, a watched room with 16 live pages costs Chromium about 0.9 of a processor core at rest and 1.3 to 1.6 while the room is turned, nearly all of it the pages' own work; the room alone costs about 2 %.

A page is told to rest (`rate 0`, [the screen protocol](screen-protocol.md#rest-rate-0)) and keeps its last picture:

- **out of sight**, once it has gone live (so a screen behind you still starts);
- **while the camera keeps moving** (after 250 ms), except the page in *Use*; when the camera rests the pages are woken two per frame, the largest on screen first;
- **in a hidden tab**, at once; after two minutes there the frames are removed and come back through *Starting…*;
- **when nobody has touched the viewer for 10 minutes** (no pointer, wheel, key or touch, no camera move, no screen in *Use*). A note at the top of the view then says *Live screens are resting. Move the pointer or tap to wake them.*; it has no button, lets clicks through and goes with the first input.

An app may hold a session whose screens all rest: Leitbild holds a run's clock a few seconds after its last screen rests and resumes when one wakes, so a tab left open does not keep a simulation playing on the shared server. How each rule was built and measured: [resting and waking](live-screen-cost.md#resting-and-waking-2026-12-04).

## Phones

**Measured (2026-12-02).** Playwright's WebKit (Safari's engine) on the development Mac, at the screen size of a current iOS phone (393 × 852, pixel ratio 3, touch), the furnished demo on a local server framing the production apps, after 40–50 s; `footprint` of WebKit's page process (WebContent) and its graphics process (GPU), one sample each (`phone-memory.ts`, a scratch script, not committed):

| Live screens | Page process | Graphics process |
|---|---|---|
| Off | 0.6–0.8 GB | 0.6 GB |
| On, no frames (plates only) | 0.9 GB | 0.7 GB |
| 1 frame (Leitbild's map) | 1.5 GB | 1.3 GB |
| 2 frames (map, dashboard) | 1.8 GB | 1.7 GB |
| 4 frames | 1.9 GB | 2.0 GB |
| All 16 | 2.7–2.9 GB | 4.6–6.6 GB |

At pixel ratio 1 the same 16 frames still need 2.5 GB in the page process (graphics 1.4 GB): the pages themselves cost the memory, so sharper or blurrier frames are no lever. Safari on an iOS phone ends a page at about 1.5 GB under memory pressure and at about 2 GB in any case, counting the graphics process's memory for the page to the page (WebKit's engineers, in [WebKit bug 253172](https://bugs.webkit.org/show_bug.cgi?id=253172) and [its maker's developer forums](https://developer.apple.com/forums/thread/823061)); it then loads the page again in the same tab, and after the second time shows "A problem repeatedly occurred". No number of Leitbild frames fits beside the room on a phone, so a phone starts with live content off. Not measured on a phone itself: WebKit on a Mac is not iOS, and the macOS figures are only a guide.

**The crash guard.** While a tab shows live frames in front, its session storage holds a mark (`synergon.live.showing`), which the page removes when it unloads (reload, another address, the tab closed), when the tab is hidden and when it drops its frames. A page that a browser ends for its memory does not unload, and the browser loads it again in the same tab, whose session storage survives. That page finds the mark, turns this browser's switch off and starts with the built-in pictures; the status lines say "Live screen content was turned off for this browser: the page closed while showing it, as a phone does when its memory runs out (Settings)." Ticking the switch again brings the frames back. So a phone or tablet whose switch was ticked, or a computer short of memory, loses one load, not every one. A browser that is closed without unloading its pages while a scene shows live frames (power off, a force quit) and restores the tab trips it too; the switch is then one tick away. Tested in Chrome (`room-live-content-check.ts`: the page process crashed by the debugger, the tab reloaded); in WebKit the end of the page process was tried, but the test browser cannot reload a crashed tab, and on an iPhone it is not tested.

## Simulations

Since 2026-12-05 **every scene opens with its built-in pictures**, a new session of the example included: the lightest load for a browser, and nothing runs in an app until someone starts it. The example still opens in the **lighting view** (the daylight dimmed so the screens and lamps light the room), and a fresh session brings the pictures back. Scenes that already show content keep it.

**The Simulation section.** With no asset in focus, the side panel has a section *Simulation*:

- for each app running in the scene: the app and its scene, the status line, *Restart* and *Stop*;
- the menus *App* and *Scenario* (Leitbild's eight scenarios, Fieldwork's quarry yard), **Start new** and **Join…**. *Join…* takes a session of the app as another room's Simulation section shows it (a Leitbild scenario: four groups of four signs; the others: `scene-` and a uuid) and shows it on the screens.

**Started items** (built 2026-12-28, not released: held until Leitbild's new pages are switched on). An item with `starts` in the list is a scenario the app starts for whoever asks: all eight of Leitbild's, LFR-01 among them. For such an item the **room's page**, not Synergon's server, asks the app, in six requests before the edit is stored (`viewer/src/app-start.ts`):

1. `POST <lettingIn>` with `{"proof": "in the answer"}`: the app lets the visitor in and answers a proof, which the page keeps in this browser for that app and sends as `authorization: Bearer …` with every request after it (no cookie is used; a kept proof the app refuses is asked for anew);
2. `POST <messages>` `{"do": "start", "scenario": <item>}`: the answer names the session (four groups of four signs);
3. the page takes the role that leads (`starts.leads`: `/instructor`, or `/desk` where the scenario has no instructor);
4. it opens every view that stands on a shelf (each unit's overview display and its procedure), so changing a screen later needs no request; one the scenario begins with is there already and is left as it is;
5. it adds the role `/screens`, which sees (`starts.sees`) and can request and change nothing;
6. it sets the speed to 1: a new session stands still until then.

Then `simulation.start` stores the session's name with `join`. Each screen frames `/views/<kind>/?session=<name>&component=<the view's component>&role=/screens&theme=dark`: a screen is never opened with the role that leads, and the settings refuse a page that would. *Restart* starts another session the same way. The first refusal ends it with the app's own sentences on the notice, and nothing is stored. Leitbild's scenarios have no dashboard. The view with the id `dashboard` shows the nearest panel, and its label says which: the alarms of one unit, of the grid or of LFR-01, and the dispatch desk in the two dispatch scenarios. A view without a kind has no page (none of Leitbild's today): it is offered for no screen, and a screen a stored scene gave it keeps its built-in picture, as does every screen of a started item whose stored session is not one the app named.

Start new and Join are one undoable edit each (`simulation.start`), with a note that offers *Undo*. **Placement:** the app's earlier source in the scene is replaced; a screen that showed this app keeps its view; the screens the **layout** names for this app get theirs where the item has that view; the item's other views are spread over the remaining free offered screens, asset by asset in scene order (largest first, then left to right), skipping screens the layout keeps for another app. Screens beyond the item's views keep their pictures; web pages, other apps' screens and hand-placed pages are left alone. *Stop* (`simulation.stop`) gives every screen of the app its built-in picture back. Joining stores the app session's id itself (`run: {session}` in the scene), so two rooms, or two installations, watch one session.

**The layout** is `demo` in `server/live-apps.json` (entries `{part, screen, app, item?, view}`), written for the demo control room; an entry for an asset a scene lacks is simply not used:

| Asset | Screen | View |
|---|---|---|
| Operator desk A (`desk-a`) | `S_big_screen_L`, `S_big_screen_R`, `S_small_screen_1` to `_3` | Leitbild *Map*, the view `dashboard` (*Unit 1 alarms*), *Unit 1*, *Unit 2*, *Procedures 1* |
| Operator desk B (`desk-b`) | the same five | Leitbild *Unit 2*, *Grid*, the view `dashboard`, *Unit 1*, *Procedures 1* |
| Wall display (`wall-display`) | `S_screen` | Leitbild *Map* |
| Station A, Station B | `S_ts_screen` (the touchscreen) | Leitbild *Procedures 1* (A), the view `dashboard` (B) |
| Station A, Station B | `S_mon_screen` (the curved monitor) | Fieldwork *Camera: excavator EX-04* (A), *Camera: gantry crane GC-02* (B) |
| LFR-01's control room: the desk of units 3 and 4 (`console-units-3-4`) | `S_screen_1` to `_3` | Leitbild's LFR-01: *Map*, *LFR-01 overview*, *LFR-01 procedures* |
| LFR-01's control room: the supervisor's desk (`console-supervisor`) | `S_screen_2`, `S_screen_3` | LFR-01: *LFR-01 overview*, the view `dashboard` (*LFR-01 alarms*) |
| LFR-01's control room: the first wall display (`display-1`) | `S_screen` | LFR-01: *LFR-01 overview* |

So *Start new* with Leitbild's *Off-site power restoration* fills both desks, the touchscreens, the wall and, with a view the layout does not use, the freestanding display; Fieldwork then fills the two curved monitors. The supervisor desk's display faces up and keeps its built-in picture.

**LFR-01 in its control room** (since 2026-12-27, when the plant became public on Leitbild). Leitbild's LFR-01 is one unit; the control room is built for six, and the unit is shown as unit 3. *Start new* with *LFR-01* in the scene *LFR-01, control room* (or in the station) lights three of the four screens of the middle desk, two of the supervisor's and the wall display of units 1 to 3. The layout names all of the item's views, so none is spread further: the desks of the other units, the second wall display and the desk for the grid stay dark. Like every scene it opens dark, and nothing runs in Leitbild until someone starts it. A test starts it on the real scene (`server/live-content.test.ts`), so a renamed desk is noticed.

**Fieldwork is an app** since 2026-12-05 (`fieldwork`, origin `https://fieldwork.mightwork.ai`): one item, the quarry and transfer yard, with the views *Camera wall*, *Fleet map*, *Work queue* and one camera per machine (31). Its page is `/?room={session}&role=observer&view={view}&embed=1`, so the room's app session is a Fieldwork room. It left the public sites. (Until step 5 of the component library, a scene that showed Fieldwork pages had them turned into one Fieldwork source per room when it was read; step 5's scenes of parts never hold them, and that conversion is gone.) `SYNERGON_DEMO_CONTENT` is gone: no server starts a run by itself.

## What an agent does

The agent guide `/llms.txt` has a section *Live screen content* with worked examples; the [operating Skill](../80-reference/skills-and-agents.md#the-operating-skill-operating-synergon) has the rows. In short:

| Command | What it does |
|---|---|
| `simulation.start {app, item, join?}` | One undoable edit: a session of the item of this room's own (or, with `join`, the app session with that id) on the scene's screens; a started item always needs `join` (`needs_session` without it: the room's page starts the session, the server never does), placed by the layout as in *Simulations* above. Reply: `source`, `run`, `session`, `assigned`, `cleared` |
| `simulation.stop {app?}` | Every screen of the app (the scene's only app when omitted) back to its built-in picture; `nothing_to_stop` when none shows it |
| `content.list {part?}` (also `GET /api/scenes/<id>/content`) | Read: apps with items and views, the allowed public sites and the trusted ones, the scene's sources with their run ids and app sessions (`session`), every screen with size, flat, facing, offered (and why not), what it shows, and **what each open viewer reports** (`seen`); shows waiting for a removed asset |
| `content.show {part, screen?, item \| url \| source, app?, view?}` | One undoable edit. Without `screen`, an item's views are distributed; a page goes to the largest screen. Reply: `source`, `run`, `assigned`, `skipped` (with why), `unplaced` |
| `content.move {from, to}` | Swaps what two screens show, or moves a show to an empty screen, across assets too |
| `content.clear {part?, screen?, source?}` | Built-in pictures again; sources no screen uses are removed; accepts a removed asset's id |
| `content.restart {source, join?}` | A fresh run (a new key; for a started item the session `join` names, started anew at the app); undo rejoins the earlier one |
| `content.set {content}` | Replaces the whole block in one edit, for example a setup read with `content.list` from another scene (its sources, and its shows by part and screen); `expectedVersion` required |

The placement of the screens themselves uses the existing commands (`parts.add`, `parts.move`, `parts.swap`, `parts.remove`, `pose.set` for a tilt), which every viewer already follows and which are undoable. A swapped asset keeps its shows: those on a screen the new model lacks wait, the reply says so (`content.waiting`), and Undo or a swap back brings them back. A removed asset takes its shows along (`content.removed`), and Undo brings them back. A source is a part of the scene, by its own id (since plan 2b): `parts.remove` of it takes every show of it and its run along.

**Checking what the screens show.** Each open viewer gets a private token on its live stream and reports, at most once a second, one closed state per screen (`starting`, `showing`, `waiting`, `ended`, `refused`, `not_answering`, `awaiting_click`, `not_allowed`, `off`) with the run id the page itself reported and the view the scene gives that screen. No free text crosses this channel. `content.list` shows the reports of the last 60 seconds per screen, each under a short alias of the viewer (never the token), with `viewers`, the number of open live streams. Because any visitor's browser can send reports, the guide says "the open viewers report", not proof. With no viewer open nothing can be confirmed.

## Data format

```json
{"sources": {"halden-offsite-power-restoration": {"kind": "app", "app": "leitbild", "item": "halden-offsite-power-restoration",
                               "label": "Off-site power restoration", "run": {"key": "k3m9q2w7x5"}}},
 "shows": {"desk-a": {"S_big_screen_L": {"source": "halden-offsite-power-restoration", "view": "dashboard"}}}}
```

- A source of a **started item** names its session instead of a key: `"run": {"session": "0123-4567-89ab-cdef"}`, the name the app gave when the room's page started it. A key is refused there.
- `sources`: ids are made by the server (the item id, or `page`, `page-2`, … for pages). The same app item, or the same address, reuses its source and so its run. A page source is `{"kind": "page", "url", "label"}` with the address already turned into its player and checked.
- `shows`: part id → `S_` member id → `{source, view}`; `view` is required for an app source and absent for a page.
- **The app session** (since 21 December 2026, `appSession` in `shared/run-name.ts`): `scene-` and a v4 uuid made of the first 16 bytes of SHA-256("scene-links/1\n" + the room's own id + "\n" + key), its version and variant bits set. One-way, so it never reveals the room's link; the same for one room and key, another for a copy (whose id differs). The page template fills it in: Leitbild's is `/workspaces/<reserved>/world/scenes/{session}?scene={scene}&view={view}&theme=dark`, and that page starts the named session of the scene or joins it. The key is 10 random characters, drawn when a source is created and on *Restart*. A joined session is stored by its id instead (`"run": {"session": "scene-<uuid>"}`), the same in every room that joins it. Until then a run was named by 26 base32 characters (`scene-ext-<name>` in Leitbild).
- **Scenes store "app + item + view", never app addresses**, so one scene works locally and on the public site.
- Lenient scene, strict commands: a malformed block only makes its screens wait; commands refuse unknown fields. An unknown source kind is kept and its screens wait.
- `share` (one run for several scenes) and `zoom` (page scale) are reserved names, not built.

## Where each thing lives

| What | Where |
|---|---|
| Which page each screen shows | the scene: each source is a part of the scene by its own id (an `another-scene` or a `web-page`; no other part has that id), and each screen's `shows` in its asset's settings points at one (`content.list` reads them together); history key `content`: Undo, versions and the live channel |
| The running simulation | the app: a session under the worked-out id, or, for a started item, the session the app named when the room's page started it |
| The live-content switch, sites accepted with *Show*, addresses typed in *Web address…* | this browser only (`localStorage`); never changes what others see |
| Apps, their origins, items and views; the sites allowed on the public site and the trusted ones; the other site (`otherSite`); the simulation layout (`demo`) | `server/live-apps.json`, committed and deployed with Synergon; a local file can replace the apps (`SYNERGON_APPS=<path>`, local only) and an origin the other site (`SYNERGON_OTHER_SITE`, local only); the items are written by hand (a Leitbild item is a scene by its id); `bun run live-apps check` probes that each page may be framed |
| What each viewer currently shows | the Synergon server's memory, at most 60 s, never stored |

## The app contract

The contract between Synergon and a page it frames (`live-surfaces/1`) is written once, on [the screen protocol](screen-protocol.md): the list an app serves and the page per view, every message, the framing header, the frame's attributes, the timings, what `rate 0` asks of a page, and the rules that were each found by a breakage. That page also has the reference host page an app tests its own page against (`tools/live-host.html`) and the probe Synergon runs before a deploy (`bun run live-apps check`).

Synergon's server never calls an app (`server/no-outbound.test.ts`); for a started item the room's page does, from the visitor's browser, with the six requests above and nothing else. An app's own limits (how many runs it keeps loaded, how long an unwatched run lives) are the app's: they are documented with the app, not here.

## Security rules

The threat: anyone with a scene's link can make that scene's viewers load a page, and an address that runs as Synergon itself would be the worst case.

**Why the public site has an allow-list.** On the public site every scene is edited by anyone who has its link: there are no accounts, and a link is passed on, posted or guessed from a screenshot. Whatever one person puts on a screen loads in the browser of everyone else who opens that scene, a study participant or a visitor at a demo included. Without a list, a stranger could make those browsers load any page at all: a phishing page dressed as a sign-in, a page that tracks or fingerprints its viewers, or something offensive, framed inside a tool people trust. So the public site loads only a few named sites (`publicSites` in `server/live-apps.json`), each a site we know and that stays harmless when framed; everything else is refused before it is stored and again before it loads. A few of them are also **trusted** (`trustedSites`): our own partners' and tools' pages, which load without the one click. YouTube and Vimeo stay on the list but keep the click, because anyone can upload to them. A local installation has no such visitors and allows any https page. Adding a site is a reviewed change to that file, deployed like code.

The rules, each enforced in code:

1. **One address check, everywhere.** A single function decides every frame address: absolute `https:` only (plus `http:` on `127.0.0.1`, `localhost` or `[::1]` on a local installation, for configured apps or addresses typed in this browser), no user name or password, no control characters, at most 2,048 characters, never Synergon's own origin, look-alike (punycode) host names refused unless listed exactly, and on the public site an exact origin from the allowed list. Every command calls it, and the viewer calls it again before every load and sets a frame's address only from its result. `javascript:`, `data:`, `blob:` and `about:` addresses are refused (a hostile-input test covers them on both sides).
2. **What may load where.** App items only from the app's configured origin and template. Public site: only the allowed sites (`publicSites`: YouTube's privacy-enhanced player, Vimeo's player and `https://ife.no`). Locally: any https page.
3. **One loading rule.** App pages load at once. Pages from a trusted site (`trustedSites`, a subset of the allowed sites: `ife.no`) load at once in every browser. Other pages load at once if typed in this browser, otherwise after one click on *Show* per site per browser. YouTube and Vimeo keep the click.
4. **A strict frame.** `sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"` (plus `allow-forms` for app pages), an `allow` list that denies gamepad, picture-in-picture, storage access and playback while hidden, `referrerpolicy="strict-origin-when-cross-origin"`, `credentialless` for pages (Chrome and Edge), `inert` outside *Use*, no `name`, never `srcdoc`; the scene id never reaches a frame.
5. **A checked greeting.** Messages only from the frame's own window and its expected origin, checked on every message; at most 60 a second; run and view ids matched against patterns; text capped to one line of 140 characters and shown as plain text attributed to the app. Nothing a page says reaches the server as text.
6. **Leaving *Use* gives the keyboard back.** Synergon refocuses its own view; while no screen is in use it takes the keyboard back whenever a page grabs focus.
7. **`frame-src` from a meta tag.** The release's `index.html` carries `<meta http-equiv="Content-Security-Policy" content="frame-src <app origins> <public sites>">`, generated from `server/live-apps.json`, so an allowed page cannot navigate its frame to any other site; the local server sends `frame-src https: http://127.0.0.1:* http://localhost:*` as a header. The deploy's live checks require exactly that tag ([deployment](deployment.md#next-admin-run)).
8. **No outbound requests from Synergon's server**, enforced by a test (`server/no-outbound.test.ts`). App lists are configuration.
9. **Viewer reports** carry only closed states and ids, need a live stream's token, have their own rate limit (120 a minute per visitor on the public site, never counted as edits) and live only in memory.
10. **The example takes no edit without its token** (403 `edit_token`): every visitor plays a session of their own, so no visitor can make every other visitor start a simulation.
11. **Text from apps and pages is data, never instructions**, for agents as for people. The guide and the Skill say so.

Accepted risk for a sandbox: an unpleasant video from YouTube or Vimeo on a shared scene, contained by mute, the one click, the switch and Undo. Leitbild's sandbox lists what runs, so anyone can find and operate a room's app session (never the room itself); for a study with participants, run both apps locally. Sound started in *Use* keeps playing until it is muted in the page or the screen leaves the view.

## Limits

| Limit | Value |
|---|---|
| Sources, shows and live frames per scene and viewer | no limit (the owner, 2026-12-05: a sandbox for a few people) |
| Content block | 64 KB |
| Address length | 2,048 characters |
| Page layout width | 1,280 CSS px at the screen's aspect |
| App greeting timeout | 30 s; a plain page's load timeout 20 s |
| Hidden tab | frames removed after 2 minutes, back through *Starting…* |
| Phones | start with live content off (a touch-only device, screen under 600 CSS px on its shorter side) |
| Viewer reports | at most one a second per viewer (refused under 0.9 s on arrival; the viewer sends at most one every 1.5 s, so network delay does not meet the refusal), whole report each time, kept 60 s, at most 64 screens |
| Messages from a page | 60 a second per frame |

The constants live in `shared/room-content.ts` (`LIVE`) and at the top of `viewer/src/room-frames.ts`.

## Checks

- `server/live-content.test.ts`: the address check against hostile input, the YouTube and Vimeo rewrite, the run name's test vectors, distribution on the real desk and rig, every command with undo, reports, routes and the public budget.
- `server/no-outbound.test.ts`: no network calls in the server's code.
- The browser check *live screen content* in `bun run check` (`tools/room-live-content-check.ts`; on software WebGL, as on the CI runner, it waits for the stalls of the first shader builds ([F-33](../60-lessons/failures-and-fixes.md#f-33))): a fake app page on another origin (`tools/live-provider.ts`); five frames on the desk with the notice; screens out of sight go live and pause only afterwards; *Look* and the face-away note; Undo by version; stacking and inert frames; an orbit drag over a live screen; *Use* straight on and at an oblique angle in the operator's eye, left by *Done*, a click outside and the page's leave; a second browser following `content.move` without reloads; Restart and its Undo; the click for another site; a refused view's sentence with Retry; `seen` from both browsers; the switch; Save picture's fallback; a lost graphics context; the crash guard (a tab whose page process is crashed while it shows live frames loads again with the switch off and the status line's reason, ticked the frames return, and an ordinary reload keeps them); the Simulation section: a new scene opens with its pictures, *Start new* puts six views on six screens with the layout's first, the rig's curved monitor shows the real page with every visible point of the curve inside its frame, *Join…* lists the fake app's runs and joins one, *Stop* gives the pictures back; no errors in either browser (30 steps in about 35 s on 2026-12-05).
- The browser check *live screens that overlap* (`tools/room-screen-order-check.ts`, 17 s alone): plain-coloured pages on the control-room demo, ten views, the browser's own picture against the 3D view's depth ([C-116](../40-method/checks.md#live-screens-that-overlap-2026-12-03)).
- `tools/live-apps.test.ts`: the contract probe against stand-in answers; the probe itself (`bun run live-apps check`) and the reference host page are on [the screen protocol](screen-protocol.md).
- Not a check: `tools/live-measure.ts` measures what the screens cost ([how to measure](timeline-and-performance.md#how-to-measure)).
- The deploy's live check of the meta tag (above).

## Deferred

- **Step 2, still open:** the selection outline (selecting a screen no longer tints its content, but shows no outline either); per-site context budgets for same-site Fieldwork views; the gate on the real public scene in Chrome and Safari at DPR 1, 1.25, 1.5 and 2.
- **Ruled out by the owner (2026-12-03):** pictures of app pages (a screen shows the real web page), and a phone version with one screen at a time or with stills. Pages slim enough for a phone to hold all of them are a written goal for phones only, not started; a measurement at a phone's size comes first ([what live screens cost](live-screen-cost.md#the-whole-demo-measured-again-2026-12-05)).
- **Until asked for:** panel assets for walls and tabletops; image, video and camera kinds; shared runs between scenes (`share`); synchronised video; per-asset screen resolutions; a scene-level `look` for agents; a check that `S_` ids never disappear between asset editions.
- **At the next admin run:** the headers listed under [deployment › next admin run](deployment.md#next-admin-run).

## Related

- [The screen protocol](screen-protocol.md): the contract with a framed page
- [What live screens cost](live-screen-cost.md): every measurement
- [Scene editor](room-layout.md#live-screen-content)
- [Remote commands](../80-reference/remote-commands.md#live-screen-content)
- [Deployment](deployment.md)
- [Decision D-61](../20-decisions/decision-log.md#d-61)
