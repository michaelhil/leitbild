---
title: Sound and voice of a driven machine
tldr: How a machine that is driven in the browser is heard (engine, wheels, gravel, hits, scraping, horn, reversing signal) and how its operator reacts aloud. Everything is made by the browser from the run's readings, with no sound files, by one mechanism that knows no machine. The owner's bar is subtle and natural. This page says how it was done, why, how it is tested, and how to extend it.
status: draft
updated: 2026-12-24
tags: [sound, voice, simulation, viewer, wheel-loader, driving]
---

# Sound and voice of a driven machine

> **Deferred (owner, 2026-12-17).** The owner listened to the synthesised blows, scrape, breath and shift sounds and rejected them: "they are nowhere near metallic bumping or scraping sounds. they all sound like white noise or musical instruments", then "defer sound work". None of it was released, and the live loader keeps its old sounds. The code was kept on a branch `loader-sounds` (commit c4702a5) of the repository the project had until 21 December 2026. That branch did not come along in the move: this repository has neither the branch nor the commit, so the files and tests this page names from that work (`viewer/src/drive-voice.ts`, `tools/drive-voice.test.ts`, the test counts) cannot be found here. On 24 December 2026 the commit was still in the older checkout on the project's computer, where no branch names it any more. **Lesson:** sounds built from tones and noise can measure right and still sound fake; real metal on metal is rattly and gritty. The next way is real recordings, varied by pitch and level and driven by how hard the blow was and what it struck. A checked shortlist (14 Freesound files, 44.6 MB, mostly CC0; downloading needs a Freesound account the owner creates) is in `work/loader-sounds/recordings-candidates.md`. The rest of this page describes the rejected synthesis, kept for its measurements and process.

## TL;DR

- **One mechanism, no machine names:** `viewer/src/drive-sound.ts` turns the run's readings into sound. Each simulation says which of its readings feeds which voice (`Simulation.sounds`, the `Voice` type in `shared/simulation.ts`). A car, a drone or a loader uses the same code. A machine with an electric motor names a reading for `hum`, how fast it turns: a soft tone that is silent at a standstill (first used by the [golf cart](../89-golf-cart/overview.md)).
- **Made, not played back:** every sound is synthesised with Web Audio from noise and tones. There are no audio files to fetch, license or keep in step with the model.
- **The owner's bar:** quiet, low and natural, in the background, never a whine or a click, never the same sound twice in a row. The first sound was "super-annoying"; the second was "better for sure".
- **Hits mean something:** how hard, against what and how fast the machine slid decide what is heard (2026-12-17, built and tested on branch `loader-sounds`, not released).
- **The operator's reaction:** after a hard hit, a breath in through the teeth, synthesised like the rest. The spoken Norwegian word ("Å nei!") is deferred: no simple way gives a natural voice (owner, 2026-12-17: "keep it simple. if its too complicated, we defer it"). The research for it is kept below.

## Where it lives

| What | File | Note |
|---|---|---|
| The voices, the mixing, mute and the key M | `viewer/src/drive-sound.ts` | knows no machine; silent by itself unless told how the run stands, many times a second |
| The contract: which voices exist and what each follows; the materials | `shared/simulation.ts` (`Voice`, `Simulation.sounds`, `MATERIALS`) | one reading per voice; `knock` is a counter, so no hit between two pictures is missed |
| Which reading feeds which voice, for the loader | `simulations/wheel-loading/model.ts` (the `sounds` table) | a new machine adds its own table, nothing in the viewer |
| What was hit and of what material | each box of the yard names its material (`made`, in `simulations/wheel-loading/yard.ts` `things()`); the run's hit detection in `model.ts` `tick()` reads it | material belongs to the thing that is hit, not to the viewer |
| How hard a blow must be for the driver to react | `simulations/wheel-loading/component.toml` (`hard-blow`) | the run counts such blows; the viewer only times the reaction |
| Feeding the sound every picture | `viewer/src/drive-stage.ts` | one call with the latest readings |
| The driver's breath after a hard blow | `viewer/src/drive-voice.ts` (`BREATH`, `TAKES`, `say`) | called by `drive-sound.ts`; tested in `tools/drive-voice.test.ts` |
| Tests | `tools/drive-sound.test.ts`, `simulations/wheel-loading/model.test.ts` | rendered offline in an `OfflineAudioContext` and measured; the first is the row `drive sound` of `bun run check` and `--short`, run with nothing beside it (beside other browser work it once heard a click that is not there) |

## How the voices are made (tested, 2026-12-15 to 16)

- **Engine:** a beat half as often as the cylinders fire, heard an octave lower ("a large engine that turns slowly, which nobody minds for long"), twice muffled, louder under effort.
- **Wheels:** rolling and slipping over loose ground, from speed and tyre slip.
- **Gravel:** each stone a short crack of noise, as many as the kilograms dug or poured per second. The first try made each stone a fading tone and "sounded like gurgling water" (the owner); a tone is a bubble, noise is a stone.
- **Horn and reversing signal:** plain, quiet, the signal pulsing once a second while going backwards.
- **Loudness:** every voice has a ceiling (`LOUD`), all of them together stay well below what a loudspeaker can, and no voice jumps: each follows its reading with a short lag (`FOLLOW`), so nothing clicks.
- **Silence by default:** a run that waits, a window that is left and a page that hangs are silent without anybody saying so. The sound starts only after the run goes on, and the switch and the key M are remembered.

## Hits and scraping (2026-12-17)

**Why it changed.** A hit was one fixed "blip": half a second of four clean fading tones (75, 310, 870, 1460 Hz), the same every time. The owner: "very unrealistic. find some more realistic meaningful sound or sounds."

**The approach.**

1. **The run says what happened:** for each new hit, its strength (closing speed, m/s) and the material of what was hit. While the machine touches and moves along something, the run also gives a sliding speed. These sit beside the `knock` counter in the voice contract, so any machine can give them.
2. **The sound follows from that, by modal synthesis:**
   - a short burst of noise first, shorter and brighter the harder the hit;
   - for thin steel panels (a lorry's body), several inharmonic tones that ring on;
   - for concrete, a short, dull, low thud;
   - under both, a low thump of the machine's own frame;
   - muffled when heard from the cab;
   - slightly different every time, so a second hit never sounds like a copy.
3. **Scraping:** a quiet grinding noise that follows the sliding speed while the machine slides along something.
4. **Loudness by strength:** a light touch is soft, a hard hit clearly louder, never harsh.

**What is built (2026-12-17, branch `loader-sounds`, not released).**

- **The contract** (`shared/simulation.ts`). Four voices beside the `knock` counter:
  - `blow`: how fast the machine closed on what it struck at the last blow, m/s, held until the next blow;
  - `struck`: what that is made of, as its place in `MATERIALS` (`"steel panel"`, `"heavy steel"`, `"concrete"`);
  - `scrapes`: how fast it slides along what it touches, m/s;
  - `wince`: a counter of the blows hard enough to make whoever drives react aloud.

  Every box a machine can touch (`World.things[].boxes`) may name what it is `made` of. The viewer hears a box without a material as heavy steel.
- **The yard names the materials**, not the viewer (`simulations/wheel-loading/yard.ts`, `things()`): the lorry's floor with the frame under it is heavy steel; its body's sides and ends and its cab are steel panels; the wall is concrete. `Yard.materials` lists them in the order of `Yard.solid`.
- **The run measures each first blow** (`simulations/wheel-loading/model.ts`, `tick()`):
  - what struck what: the first pair of boxes, one of the machine and one of the yard, that would go deeper;
  - the closing speed: the striking box is moved on once more by what it moved in that step; how much deeper that takes it, per step, is the speed along the line of contact. If that gives nothing, the box's own speed is used;
  - a hard blow: one that closes at `hard-blow` = 1.2 m/s or more (`component.toml`; decided: walking pace) adds one to `hard-blows`;
  - sliding: while it touches, for every box within 5 cm (`AIR`) of the lorry or the wall, how far it went in the step less how far it came nearer or went away; the fastest of them, smoothed over 0.1 s, is `scrape`;
  - measured (tested): into the wall the blow is within 3 % of the speed just before (0.22 m/s for 0.22, 4.07 for 4.07); pressed against it, sliding reads 0; pulled away at a slant, up to 0.76 m/s; the bucket lowered against the lorry's floor, up to 1.4 m/s;
  - the readings are `blow`, `struck`, `scrape` and `hard-blows`, mapped to the voices in the run's `sounds` table. `drive-stage.ts` is unchanged: it already passes every reading.
- **The sound of a blow** (`viewer/src/drive-sound.ts`, `strike()`). All its numbers are in the tables at the top of the file: `SOUNDS`, `THUMP`, `HARD`, `RISES`, `CAB` and `LOUD.knock`.
  - **The crack:** white noise, 3 ms long for the softest blow and 15 ms for the hardest, through a low-pass that opens from 300 Hz to the material's `crack`: 4 kHz for a steel panel, 3 kHz for heavy steel, 1.3 kHz for concrete.
  - **The ringing:** one fading sine for each of the material's modes (Hz; seconds to die to a third; level):
    - steel panel: 105, 186, 321, 339, 420, 510, 555 and 729 Hz, the ratios of a plate of 1.7 by 1, dying in 0.22 s down to 0.05 s;
    - heavy steel: 72, 167, 298 and 441 Hz, dying in 0.08 s down to 0.025 s;
    - concrete: 64 and 121 Hz, dying in 0.03 s and 0.02 s.

    A soft blow hardly reaches the higher modes: each is turned down by (its frequency / the lowest)^(−1.2 × (1 − hardness)).
  - **The machine's own thump:** 46 Hz, dying in 0.09 s, under every blow, at 0.45 beside a steel panel and 0.7 beside heavy steel or concrete.
  - **Loudness:** hardness is the closing speed over 2.5 m/s (`HARD`), at most 1; the level is 0.15 (`LOUD.knock`) × hardness^0.7. Measured in 30 renders each: a touch of 0.2 m/s lies 11–19 dB under the hardest; the hardest peaks at 0.10–0.19 of full scale (the engine at full effort peaks near 0.09); anything harder than 2.5 m/s is no louder.
  - **The cab:** everything struck or scraped passes one low-pass at 1.4 kHz, Q 0.5 (`CAB`). The driver always hears from the cab (judgment: no voice of the drive has a listener outside yet).
  - **Variation:** every blow draws its own numbers: mode frequencies ±3 %, levels ±25 %, decays ±15 %, the crack's length ±20 % and brightness ±15 %, and its own stretch of noise. Measured: two blows on the same panel are at most 0.91 alike, where 1 is a copy.
  - **The blip is gone.**
- **Scraping** (`drive-sound.ts`): the crackling noise the tyres use (`grains`), looped, through a band-pass (Q 1.1) at the material's `grinds` (900 Hz for a steel panel, 700 for heavy steel, 450 for concrete), with a low rumble below 140 Hz, through the cab. Its level is 0.2 (`LOUD.scrape`) × (speed / 1 m/s, `SLID`)^0.6, and its noise runs faster as it slides faster. Measured: about −37 dB at 1 m/s, some 8 dB under the engine at half effort.
- **Tests** (tested, 2026-12-17):
  - `tools/drive-sound.test.ts`, 10 tests, which passed six runs in a row. The new ones: "a blow is as loud as it is hard…", "what is struck is heard…", "scraping follows how fast it slides…" and "after a hard blow whoever drives draws breath…". The old tests for loudness, clicks and all voices at once now include the new voices, with the hardest blows and the reaction; all at once still stays under 0.9 of full scale.
  - `simulations/wheel-loading/model.test.ts`: "a blow is as hard as it closed, and on what it struck, and only a hard one makes the driver react; sliding along is heard while it touches, and neither pressed nor backed off". All 77 tests of the file pass.
  - The thresholds come from measured spreads (30 renders of each blow, 20 of each comparison), as the lesson below asks.
- **Listening:** `work/loader-sounds/listen.html` (not committed; open the file in a browser). It has the old blip, light, firm and hard blows on the lorry's body, its frame and the wall, three hard blows in a row, scraping along steel and along concrete, and hard blows with the driver's breath, each with or without the engine idling and made afresh by the drive's own code. After a change, rebuild it with `bun work/loader-sounds/build.ts`.
- **A simpler-reviewer pass** (a fresh agent): acted on: the thump no longer falls in pitch (that is the electronic kick drum), the modes' levels are written directly, and the reaction plays straight into the mixer. Not taken: dropping the scraping (it was asked for), deciding the hard blow in the viewer (the threshold was asked for in the run's table), and two materials instead of three (a bucket carried low strikes the lorry's floor, heavy steel, most often).
- **What may still sound wrong** (judgment; nobody has listened yet):
  - the panel's ring is made of pure sines; if it sounds synthetic, try band-pass resonators struck by the crack's noise (each with Q = π × frequency × decay);
  - the scraping uses the same crackle as the tyres slipping;
  - the thump is a plain low sine.

## The operator's reaction (2026-12-17: the breath built, the word deferred)

**Decision (owner, 2026-12-17):** "keep it simple. if its too complicated, we defer it". Only the synthesised breath through the teeth is built. The spoken word waits until there is a simple way to a natural voice. Ways that were looked at and not taken:
- **Claude's own voices** (the Claude app's voice mode): not offered to developers. The Claude API has no speech output (checked against its documentation, 2026-12-17).
- **Synthesising the word ourselves:** possible in principle (a source–filter voice model), but too complicated for the gain.
- **A Norwegian open speech voice** (Piper, 63 MB, CC0): it reads aloud flatly, and it would add a download.
- **A real person's takes:** still the most natural way, if the owner wants the word later.

**What is built: the breath (2026-12-17, branch `loader-sounds`).**

- **When** (the trigger, in `drive-sound.ts`; tested): the run counts a hard blow when it closes at 1.2 m/s or more (`hard-blow` in `simulations/wheel-loading/component.toml`; voice `wince`, reading `hard-blows`). 0.2–0.35 s later (`REACT.after`) `say()` plays a take other than the last one straight into the mixer, so the M switch mutes it; after that no reaction for 8–12 s (`REACT.gap`).
- **Where:** `viewer/src/drive-voice.ts`.
  - `TAKES` holds three breaths: quick, plain and slow, each with `word: ""`.
  - `say(ctx, out, when, take, rnd)` schedules one take and returns how long it lasts, in seconds.
  - `breath()` gives the same samples, so they can be measured without a browser.
  - Every number is in one table, `BREATH`, with its reason.
- **How it is made:** white noise from `rnd`, filtered sample by sample in our own code (the same filters as Web Audio's, from the Audio EQ Cookbook), into a buffer that `say()` plays at `when`. Making a take takes about 6 ms.
  - **The hiss:** the first recipe's chain. A highpass at 2 kHz, then a bandpass (Q 1.4) whose centre glides from 4.8 to 5.6 kHz over 250 ms, then a lowpass at 9 kHz.
  - **The start:** a 4 ms "ts" through 2.5 kHz, 3 dB under the hiss's peak.
  - **The envelope:** as in the first recipe, with a ±10 % tremble at 9–12 Hz. It is cut where it is 40 dB down, with a 15 ms fade.
  - **Every play differs:** ±20 % in each time, ±8 % in all frequencies, up to 1.5 dB softer, and new noise.
  - **The takes:**

    | Take | Length | Centre of the hiss |
    |---|---|---|
    | quick | 0.30–0.39 s | 5.1 → 5.9 kHz |
    | plain | 0.41–0.53 s | 4.8 → 5.6 kHz |
    | slow | 0.54–0.70 s | 4.4 → 5.2 kHz |
- **Left out of the first recipe, because measuring showed they change nothing one hears:**
  - **The "air" band:** computed exactly, with real phases, it changes the spectrum by at most 1.6 dB anywhere from 3 to 12 kHz. Two plays differ by more than that.
  - **The whistle:** at −16 dB it lies on average 2.8 dB under the hiss within its own critical band. At 4 kHz that is about the threshold for hearing a tone in noise (critical ratio about 24 dB, Hawkins & Stevens 1950), and this whistle is a narrow band of noise, which is harder to hear than a tone. Made louder, it risks sounding like a kettle.
  - **The 9 ms cab echo:** it belongs to everything heard in the cab, so to the mixer, if anywhere.
  - **The ±2 % in speed:** the ±20 % in times and ±8 % in frequencies already cover it.
- **Loudness:** `say()` writes the breath at its final level, at most 0.075 of what a loudspeaker can. That is 6 dB under the hardest blow (`LOUD.knock` 0.15), so the node it is given should pass it unchanged.
- **Tests:** `tools/drive-voice.test.ts`. Each take is played by `say()` into an `OfflineAudioContext` in a headless, muted browser, and the test checks that:
  - it lasts as long as `say()` says, with silence before and after;
  - its peak lies between 0.06 and 0.075;
  - nothing clicks at either end: no step between two samples is larger than 1.25 times the largest inside, as for every other voice (the "ts" reached at most 1.03 in 450 plays);
  - the "ts" stands at least 2 dB above what follows it;
  - it is coloured like a man's "s": strongest between 4 and 6.4 kHz, at least 25 dB down below 1.5 kHz, and its centre rises;
  - no two plays are alike, while the same chance gives the same breath.

  The thresholds were set from 450 plays measured beforehand.
- **Listening:** `work/loader-sounds/voice/voice.html` (not committed). It plays three plays of each take, singly or in a row, and each take after a hard blow with the engine idling, made afresh by the drive's own code.
- **What may still sound synthetic** (nobody has listened yet):
  - **Nothing below 2 kHz:** a real breath through the teeth also has some air in the throat and nose, coloured by the mouth. A pure 2–9 kHz hiss may sound like air from a hose or a tyre valve. If it does, the first thing to try is a faint, broad "h" below 2 kHz, about 20 dB under the hiss.
  - **Little movement in its colour:** it moves only by the one glide and the tremble. Real turbulence wanders as the jaw and lips move.
  - **One smooth swell:** a real breath sometimes catches, or comes in two pulls.

The research below is kept for whoever takes it up. The breath's recipe in it is the first one; what was built from it is above.

The owner: "a sound of an operator sucking in air through his teeth and saying "Oh no!", or better, the equivalent in Norwegian".

- **When:** only after a hard hit (above a closing speed set in the run's table), at most once in several seconds, a short moment after the impact, so it is a reaction and not an echo.
- **Timing:** the breath comes 0.2–0.35 s after the impact and the word 50–150 ms after the breath. There is at most one reaction every 8–12 s, and each time a take is picked at random that differs from the last one, played ±2 % in speed. It goes through the same mixer as every other voice, so the M switch mutes it too.
- **The breath through the teeth can be synthesised** (judgment, from published measurements of a man's "s", which peaks at about 4–6.4 kHz). It has no pitch, so it is the easiest part of a voice to fake. It is about 0.45 s of white noise:
  - **filters:** a highpass at 2 kHz (Q 0.7), then a bandpass at 4.8 kHz (Q 1.4) whose centre glides to 5.6 kHz over the first 250 ms (faster air gives a higher hiss), then a lowpass at 9 kHz;
  - **air:** a second bandpass in parallel at 7.5 kHz, Q 2, 8 dB below the body;
  - **whistle:** in some takes only, a narrow bandpass at Q 35 gliding from 3.4 to 3.9 kHz, 16 dB below the body, fading in after 100 ms and wobbling ±20 % at about 7 Hz;
  - **onset:** a 4 ms "ts" click through 2.5 kHz;
  - **envelope:** up to 0.6 in 30 ms, to 1.0 at 160 ms, held to 260 ms, then falling away with a time constant of 45 ms, with a ±10 % tremble at 9–12 Hz;
  - **variation:** every time ±20 % in its times and ±8 % in its centre frequencies;
  - **level:** 8–10 dB below the word, with a 9 ms echo at −14 dB for the cab.

  Next to a recorded word it can sound too clean, so a breath recorded together with the word is better, and the synthesised one serves for breath-only reactions.
- **The word must be a real Norwegian voice** (researched 2026-12-17; nothing was downloaded):
  - **Open recordings without an account:** Wikimedia Commons and Lingua Libre hold only two dictionary-style readings ("uff da", CC BY 4.0, and "nei", CC0). Neither is an exclamation, so neither meets the bar. Språkbanken's conversation corpus is CC0 but 2.35 GB at 16 kHz, and finding a usable exclamation in it is a long shot. Freesound needs an account, so it is out.
  - **Open speech software run locally:** Piper's Norwegian voices (CC0, about 63 MB, plus a Python program) only read a manuscript, without emotion. Chatterbox (MIT) has emotion control but needs about 3.2 GB and PyTorch, clones a reference voice, watermarks its output, and is weak on single short words. Both are Python, against the project's Bun-only rule.
  - **The browser's own voices** (Nora and Henrik on macOS and iOS, Jon on Windows, others on Android) are reading voices that differ for every visitor and cannot go through the cab's sound. Without a Norwegian voice installed, an English one would say "Uff". They fail the bar.
  - **A real person, recommended:** about 15 takes in 10 minutes on a phone, at least 3–4 takes of each of four words with the breath in the same take, plus 3 breath-only takes.
    - **How:** muttered to oneself, not acted (someone banging the table helps), in a parked car with the engine and fan off as a ready-made cab, the phone 20–30 cm away and about 45° to the side, with 2 s of silence before each take.
    - **Format:** lossless (the Voice Memos app of iOS set to Lossless, or a WAV recorder on Android), sent as originals, not through a chat app.
    - **For the web:** each take trimmed, levelled, faded and exported as mono AAC or MP3 of 10–20 KB, under 250 KB in all.
    - **Consent:** the speaker agrees in writing to public use, since a voice is personal data.
- **Words** (judgment, for a native speaker to confirm): "Oi!" (the most natural first reaction), "Uff!" or "Uff da" (a wince), "Søren!" (a mild oath, natural for a grown operator), "Pokker heller!" (mild), and "Å nei" only as a low, falling mutter (otherwise it sounds theatrical). "Fillern" is a mild extra. "Faen", "helvete" and "jævla" are out on a public page.
- **Ranking:**
  1. A real person, with the breath recorded in the same take.
  2. The same, with the synthesised breath for breath-only reactions.
  3. The dictionary clips (fail the bar).
  4. Speech software, then the browser's voices.

  Paid or account-bound services are out.

## How the work was done (the process to repeat)

1. **Start from the owner's words,** kept verbatim on this page. The owner judges by ear and by subtlety. Ask what they dislike before tuning what they did not mention.
2. **Find what the run already knows** before inventing anything. The loader already knew what it hit, with which part and how fast; only the sound threw that away.
3. **Make the contract general first** (reading → voice), then the sound for one machine. No machine name may appear in `drive-sound.ts`.
4. **Synthesise, with no files.** Nothing to download, license or keep in step, and every variation is free.
5. **Test by measuring rendered audio, not by listening alone:** render offline, then measure peaks, loudness ceilings, clicks (no sample-to-sample step larger than in the sound itself), silence after the run stops, and that a light hit is quieter than a hard one. One lesson: a random sound passed its test 58 times in 60. The two failures were real (it could clip), so a test that fails by chance is measured, not just run again.
6. **Let the owner listen before release.** A listening page puts the old sound and the new ones side by side (under `work/`, not committed). Nothing goes live without the owner's yes.
7. **Ask "could this be simpler?"** at the end: the smallest change that already sounds clearly better wins.
8. **Judge each part of a recipe against what an ear can hear,** not only against nothing. Compute the part's effect exactly, then drop it if it is smaller than the difference between two plays, or if it lies under the masked threshold. The breath lost two of its parts this way (see the reaction section).

## How to extend it

- **A new machine:** give its simulation a `sounds` table that maps its readings to the voices. Give the things it can hit a material, and report hits and sliding through the same contract. Change nothing in the viewer.
- **A new material:** add it to the material table with its few numbers (ring, brightness, how long it lasts). Each number has a reason written beside it, as every number in this project has.
- **A new voice:** add it to `Voice` in `shared/simulation.ts` with the reading it follows and its unit. Give it a loudness ceiling in `LOUD`, and extend the tests for loudness and clicks first.
- **A new reaction or language:** the reaction follows from hit strength; more takes or another language are more entries in its table, never new code.

## Open questions

- The spoken word after a hard hit is deferred (see the reaction section): whether it comes back, and by which way.
- No person but the owner has listened yet, and nobody on a phone's loudspeaker.
- The pumps and hydraulics are not heard yet.

## Related

- [Wheel loader: driving and lessons](../77-wheel-loader/driving-and-lessons.md), its "Sound" paragraph.
- [Wheel loader: review and lessons](../77-wheel-loader/review-and-lessons.md).
