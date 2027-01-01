---
title: "Wheel loader: driving and lessons"
tldr: The loader is driven with two levers, pedals and switches, by keys, mouse or game controller, or the simple way: W A S D or the arrows, I J K L for the bucket, Space to brake and four digits, or two round sticks by finger. It digs, carries, tips and can fall over on a flat yard. Six lessons and a one-page brief use the same run. No person has tried the lessons yet.
status: living
updated: 2027-01-01
order: 4
tags: [wheel-loader, driving, simulation, training, remote-operation]
---

# Wheel loader: driving and lessons

## TL;DR

- **The levers go as in the machine:** back raises, forward lowers, left rolls the bucket back, right tips it. The steering lever sets how fast the machine bends; let go, it *stays* bent.
- **For guests there is a simple way:** W A S D or the arrows to drive, I J K L for the bucket, Space to brake, and four digits; or two round sticks by finger or mouse. A careful driver in the run moves the other real levers, no faster than a hand. Only the button that opens the line leaves it.
- **Digging is worked out, not played back:** the gravel keeps its amount, the wheels can spin, the engine can be held down, the machine can tip over.
- **Honest on flat ground, up to 15 % straight up or down and 10 % across.** The loader's own page shows a flat yard; the quarry of the Norway page has real ground ([other ground](#other-ground-than-the-flat-yard)). Do not use either to judge a real slope.
- **Tried by scripts.** The owner drove an early version; nobody else has, and no operator.

![The view from the cab while the bucket is in the heap, the small line of controls at the foot](../img/wheel-loader/cab-digging.jpg)
*Filling the bucket, seen from the seat. The edge is hidden, as in the real machine.*

## Levers and keys

| What | Key | Controller |
|---|---|---|
| Bend left, right (stays bent when let go) | A, D | left stick |
| Raise, lower the arms | I, K | right stick forward, back |
| Roll the bucket back, tip it | J, L | right stick left, right |
| Accelerator; also speeds up the pumps, so the arms | W | right trigger |
| Left brake, lets go of the drive first | X | none |
| Brake | Space | left trigger |
| Forward, neutral, reverse | F, N, R | RB, right stick pressed, LB |
| Parking brake on, off | P | left stick pressed |
| First gear for digging | G | none |
| Return to dig: the bucket goes back to digging height by itself | 1 | A |
| Carry; raise to height; tip | 2; 3; 4 | X; Y; D-pad up |
| Float: the arms follow the ground | 5 | D-pad down |
| Horn; engine off and on | H; Esc | B; none |
| Next view; sound on and off | C; M | View; none |
| Start, pause, continue (the button pulses while it waits) | Enter, or simply drive: any of its keys starts it | A starts, Menu also pauses; or simply drive: a stick past half way, a trigger or a button starts it |

- **Return to dig and float are refused with a load in the bucket,** and the line says why. Before that rule, one slip of a finger spilt 3.5 t.
- **The small line at the foot** shows load, edge height, bucket angle, pedals, levers, and whatever is switched on. It moves, grows at its corner and opens for everything else: lever lock, added delay, all switches.
  Closed it takes 5.8 % of a window 740 pixels wide, 3 % at 1440 (measured).
- **A drawn lever can be taken with the mouse.** The mouse alone cannot do a whole round, because digging needs pedal and lever at once.
- **Leaving the window** puts all levers to rest, and the run waits.

**The controller.** Whichever hand moved last has the levers. The press that wakes a controller does nothing else. Only the window in front listens. A push within 15° of straight counts as straight. The signs in the line change to those of the hand in use.
In the guest's round, and only there, it drives the simple way (below).

Until now only a made-up controller, worked by a script, has driven the loader. Nobody has tried it with a real one.

## The simple way

W and S or the up and down arrows go, A and D or left and right turn. `1` Dig, `2` Carry, `3` Up, `4` Tip.
**The bucket is the guest's own:** I and K move the arms, J and L the bucket, the keys of the real loader lever. I raises the arms and K lowers them, and the top of the Bucket stick is up, everywhere: in the simple way, in the opened line, in the lessons and on a controller (the owner, 2026-12-31: "feels right").
The real lever lowers the arms pushed forward. Until 2027 the opened line, the lessons and a controller had it so. J rolls the bucket back and L tips it.
A key moves the lever as fast as a hand (0.35 s to its end). It ends whatever `1` to `4` was doing to the bucket; standing, the driver gives it the accelerator as he does for those.
**Space brakes and never reverses:** held, it presses the real brake at a hand's pace, and the driver lets go of the drive meanwhile, even with W or S still held; let go, he holds the machine where it stands. Pulling back with S while going forward still brakes and then reverses, as before. The driver in the run goes 12 km/h straight on, 8 in the tightest bend and 4 with the arms right up.
Told nothing more, he lets it roll and brakes more and more, within four metres; with the arms up at once. He stays in gear until it stands, so that short presses add up.
**His hands and feet are no quicker than a person's:** a lever goes from rest to its end in 0.35 s and back in 0.15 s, as a held key moves it, and he no longer speeds the engine up to bend faster.
Before, a held arrow bent the standing machine half way in 0.8 s and a held A in 1.7 s; now both take 1.7 s. From rest to 5 km/h takes 1.2 s with the up arrow and 1.1 s with the accelerator, as before (measured in the run, 2026-12-17).

**The line shows what the guest uses and nothing else:** two round sticks, Drive (W A S D) and Bucket (I J K L), with a small picture inside the rim for each way (forward, back, left, right; arms up and down, roll back, tip) that lights while it is in use, and the key's letter small outside;
a Brake button with its Space sign beside the Drive stick; speed and load, small (a run marks which of its readings a guest reads); `1` to `4`, each only a picture of the pose it leads to and its number, no word (its name, "Dig (1)", is its tooltip and what a screen reader says);
play and pause as one round green button; one camera button for the view.
Parking brake, forward, neutral and reverse are not shown: the driver sees to them. **What the sticks and pictures are comes from the run's table** (`simple`, `stick`, `glyphs`, `glyph`): the viewer names no machine.
**Keys, mouse and fingers work together:** a stick can be dragged anywhere inside its circle, two at once on a touch screen, with a key held; each lever goes as far as whichever is further from rest. The knob is small (a quarter of the circle) and see-through, so the picture under it shows.
**One rule fits the line to the window:** in one row, or `1` to `4` on a row of their own, or the rest above them between the sticks; if the words a guest still sees on its buttons (Brake, Start again) would get smaller than 18 px in all three, first the keys' letters round the sticks go, then the word of Start again (its picture stays). On touch every button is at least 44 px and each stick at least 72 px across.
Measured 2026-12-17: closed, it takes 18 % of a 740 × 727 picture (two rows), against 8 % before the bucket stick and the pictures.
**Only the button at the end of the line changes it** ("All levers and switches"). No key does. Opened, the keys are the real levers, W the accelerator in whatever gear is chosen; closed again, W goes forward once more.
Before 2026-12-17, any key of the real levers, W among them, opened the real levers by itself, and the guest lost the digits ("I can't any more just hit start and drive", the owner).
**Start again** stands at the end of the line in every hand, closed or open, and puts a machine that has tipped over back on its wheels where it began.
The first driver kept to 8 km/h, braked at every letting go and changed gear at every press: "as if it has the handbrake on" (the owner, on the first evening). With a key held, a beginner's machine stood nearly still a third of the time.
**He finds the lorry by himself.** With a load held above its side, and the lorry within 16 m and roughly ahead, he steers to the middle of its body and stops with the edge 1 m in. The guest only holds the up arrow. Whoever steers has the machine for as long as he steers.
Why: the owner's own round ended with 2.2 t in 180 s. In the run, digging forgives nearly everything, but 2 m beside the lorry's middle costs up to 3 t and 3 m up to 5 t. Of 18 scripted beginners who backed off too short, too far or too crooked and then held only the up arrow, 14 now tip the whole load on it, against 2 before. The other four had backed off until they faced away from it.

It gives way as soon as somebody takes a real lever, pedal, direction or parking brake in the opened line. A scripted guest put 7.3 t on the lorry in 31 s from before the heap.
At the end the view rises, so that the guest sees what lies on the lorry.
Lessons 1 to 6 do not have this way.

**With a controller in the guest's round** the left stick is the four arrows, the right trigger goes forward and the left trigger brakes; A, X, Y and D-pad up are `1` `2` `3` `4`, and the words in the line carry those letters.
Before, the controller had the real levers there too. The round then asked for Carry and Tip, for which it has no button, and began in neutral, so that the trigger did nothing.
The reason against it still holds for the lessons: a hand that learns the real levers must not learn that pulling back reverses. A guest learns no levers.
Escape, which many press to leave a full screen, stops the engine in the opened line and in the lessons; in the simple way it only lets the run wait.

![The guest's round from outside: one sentence says what to do, the key to press is ringed](../img/wheel-loader/guest-round.jpg)
*One sentence for each step, and the key to press has a ring round it.*

## Three views

- **Cab:** from the driver's eye, 75° across. The head turns by half the bend and goes up with the raised bucket. The large screen on the right shows the load in the bucket and on the lorry, and going backwards what the rear camera sees. With the bucket flat, **the cutting edge cannot be seen**, as in the real machine: its own back hides it.
- **Outside:** turns with the machine. The best one for seeing the gap to the lorry. What stands between the eye and the machine gets out of the way, as walls do in the rooms:
  the wall is not drawn, the lorry is seen through, and gravel sinks to the line of sight. In the run nothing of it moves.
- The simple way has the first two; one camera button, or `C`, goes from one to the other, and its picture shows which is in use. Opened, it goes through all three.
- **Rear:** mirrored like a screen in a cab, from the skyline down to the machine's own tail.

## How the digging is worked out

1. **The ground is a map of heights,** in squares of 10 cm on a yard 51 m wide. Heights are whole numbers, so no gravel appears or is lost.
2. **The edge cuts what it meets.** Cutting takes 35 J a kilogram, worked out from a study that measured digging, and more the higher the gravel stands above the edge.
3. **The pile pushes back** on machine and arms. Lifting puts weight on the front wheels: that is why a little lift stops them spinning.
4. **The bucket holds what its own outline holds.** What is too much, or rolls over the rim at a bump or a hard brake, falls and is counted.
5. **Gravel left steeper than 36° slides** until it rests.
6. **One engine feeds everything:** wheels through converter and four gears; steering, lift and tilt through shared pumps. Raise and push together and the engine is held down.
7. **120 small steps a second.** The same inputs always give the same result.

How well this fits what is published: [Measurements and accuracy](measurements-and-accuracy.md#ours-beside-the-published-numbers).

### Other ground than the flat yard

Since 2026-12-18 the run no longer takes its yard from fixed numbers in the code. Floor, heap, lorry, solid things and starts come from a *layout* (`simulations/wheel-loading/yard.ts`); the yard on the page
is one, made from the loader's own values (`today.ts`), and goes on exactly as before: `same.test.ts` holds a whole round and a minute of random hands to the last digit. Since 2026-12-23 one page offers other ground: the Norway
page, where the loader works in the Halden quarry on the country's own heights, in crushed stone, beside the tipper truck ([the Halden quarry in the Norway page](../50-implementation/deployment.md#the-halden-quarry-in-the-norway-page)). Nobody has tried the points below there yet.

- **The floor has a height.** Gravel slides on floor and layer together, the bucket and its edge rest on the floor, and nothing is dug out of it.
- **A ramp is firm.** Only *loose* gravel steeper than 15° stops a tyre. Full pedal at a firm ramp of 30 %: it stopped dead before, now it climbs at 6 km/h.
- **The weight leans downhill.** Parked, empty, the rear tyres carry 17.2 t on the level (inside what the machine's facts state: 16.8 t, give or take 1 t, with the bucket down), 18.3 t facing up 10 % and 16.1 t facing down it. Before, it was 17.2 t everywhere.
- **The careful driver of the simple way knows hills:** he holds the machine where it would roll, and lets go only when the push carries it. Loaded and down 15 % he needs some 32 m to stop from 14 km/h.
- **Crushed stone** is a second set of values beside gravel (`[types.crushed-stone]` in `component.toml`). Its slope at rest, 35°, is measured at the Halden quarry; the rest are guesses, but for how full the bucket gets.
  The good bucket brings 8.9 t instead of 9.1, and full pedal drives half a metre less deep into the heap.
- **Still one patch of 51 m that can be dug.** What is tipped beyond its rim lands at the rim.

### Within what limits it is honest

| | |
|---|---|
| Flat, hard, dry ground | what it was made and tested for |
| Straight up or down, to 15 % | pull, brakes, speed and the weight on each axle: standing, within 2 % of a calculation beside it. At 25 % it is 3 to 4 % off |
| Across a slope, to 10 % | it leans and stands. Bucket full and high, fully bent downhill, ours goes over between 22 and 25 %; **a real one sooner, from some 16 to 18 % by our estimate,** because the tyres give and lean it further, which ours leaves out |
| Steeper than that | do not believe it. Tyres never slide sideways, and no load runs out over the lower side of the bucket |
| In a bend across a 10 % slope | the warning comes 1.6 s before it lies there, not 2 s, when it bends downhill |
| Fast in a bend | it tips over, with a warning at least 2 s before in the test. The speed (about 20 km/h empty, fully bent) is a guess, because the tyres never slide sideways |
| Push, grip, digging force | estimates; no open source gives them for this machine |

Two known weaknesses:

- Pedal, lift and roll-back all held at once fill the bucket as quickly as the good way: 8.5 t in 3.5 s. About a hundred settings were tried without a cure that kept the good way good.
- Driving fast into the heap with the bucket rolled back at once fills it too: 5.2 t at 4 km/h, 6.9 t at 8, 9.0 t at 12. The good way gives 9.1 t, which is just what the maker allows (9.0 t). Lesson 4 says that such a bucket slides out half empty, which is true only at walking pace.

## Lessons and brief

| | What is learned | Begins |
|---|---|---|
| Try it: one round | nothing; a guest fills, drives and tips once | before the heap |
| 1 Drive and stop | directions, brakes, looking back | in the yard |
| 2 Steer | it stays bent; straightening; reversing | in the yard |
| 3 Move the bucket | heights, angles, carrying height, return to dig | standing |
| 4 Fill the bucket | drive in, lift a little, roll back in short pulls | before the heap |
| 5 Over the lorry and tip | height first, then slowly in; straight back out | before the lorry, bucket full |
| 6 Load the lorry | two whole rounds, then park | before the heap |

A step is done when the machine shows that it is done, not when somebody clicks. The levers it needs are ringed; a mistake is told while it is being made.
At the end there are at most three numbers (load, spilt, touched) and no time, because a clock would teach a beginner to hurry. Only the guest is told the time.

**The brief** is for somebody who knows the work: one page, about 440 words, put together from lesson 6, the machine's facts and the run. It shows what must be so first,
load, payload, height of the lorry's side, dumping and carrying height, which way the levers go, what goes wrong, and what is not as in a real cab.

![The brief on one page, with loads, heights and the levers' directions](../img/wheel-loader/brief.jpg)
*The brief for somebody who knows the work.*

**Checked so far:** on 2026-12-15 a script took the guest's round and lessons 1 to 6 to "Done." on the finished page. No person has tried them.

Since 2026-12-24 a test holds the seven jobs (the guest's round and the six lessons) against mistakes (`jobs/wheel-loader/mistakes.test.ts`). A beginner's hands make each of the 17 mistakes a step tells of, in the real run, and the step's sentence has to be told. Fourteen mistakes are planted in the lessons as written, two in each job, and the fit against the run refuses each by name.
Seven more are planted that neither sees, such as left and right exchanged in a step's words, or a carrying height too high to see over the bucket: only somebody who knows the work can find those. Lesson 3 tells no mistake at all.

### What was planned and is not there

A walk round the machine before starting; a lesson on the remote station (delay, frozen picture, handing over). The plan had eight lessons of 45 minutes; what is built is the practice part of six.

## What a trained driver would miss

- **The feel.** No seat that nods, no lever that pushes back. A driver feels the pile through both.
- **Distance.** A picture has no depth; everybody stops too early or too late at first. The bucket's shadow on the lorry helps most.
- **Their own levers.** Most machines of this kind have two levers and a steering wheel; this one has the single lever and the steering lever, both extras. With two levers, tipping is *forward* and not to the right.
- **Ground.** No mud, ruts, slope or wet gravel, and no big stone that stops the bucket.
- **Sound.** Engine, wheels, blows, horn and reversing signal are there, and gravel that is dug or poured, as loud as there is much of it; the pumps are not. The first sound was "super-annoying" (the owner). The engine is now heard an octave below its real beat,
  twice muffled, and all of it some 15 dB quieter to the ear: "better for sure" (the owner).
- **People.** Nobody walks in this yard. In a real one that is the first danger.

It is practice for the order of the work and not a qualification. In a published trial with three experienced operators, loading by remote control took 70 % longer a round and moved 42 % less ([study, 2018](https://www.ijeetc.com/uploadfile/2018/0720/20180720114614171.pdf)).
