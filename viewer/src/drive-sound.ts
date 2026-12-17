// What a driver hears of a machine that is steered: engine, wheels, gravel, blows and scraping, horn and the signal for going back, all made here by the browser's
// own audio from the run's readings; and after a hard blow the driver's own breath (drive-voice.ts). It knows no machine: the simulation names the
// reading of each voice (Simulation.sounds), and what it strikes is a material. It is silent by itself unless it is told again and again how the run stands:
// so a run that waits, a window that is left and a page that hangs are silent, and nobody has to say so.
import { MATERIALS, type Material, type Read, type Simulation, type Voice } from "../../shared/simulation.ts";
import { button, h } from "./dom.ts";
import { say, TAKES, type Take } from "./drive-voice.ts";
import { store, stored } from "./room-controls.ts";

type Sounds = NonNullable<Simulation["sounds"]>;
/** How loud each voice is at its loudest, as a share of what a loudspeaker can: all of it stays in the background, and all at once stay far below 1. */
const LOUD = { beat: .11, clatter: .025, rolls: .12, slips: .12, gravel: .16, knock: .15, scrape: .2, horn: .05, back: .06 };
/** The engine is heard an octave below its beat: as a large one that turns slowly, which nobody minds for long. */
const OCTAVE = .5;
/** So much gravel on the move is as loud as it gets, kg/s; so many stones are heard in a second of it. */
const HEAP = 6000, STONES = 420;
/** Seconds in which a voice gets two thirds of the way to where it should be: no jump is heard; after which all is silent if nothing more is told; one sound of the signal and its pause. */
const FOLLOW = .04, LEFT = .25, PULSE = 1;
/** So fast a blow is as hard as it gets, m/s, and how its loudness rises towards that: a tenth of the hardest is a fifth as loud. So fast a slide is as loud as it gets, m/s. */
const HARD = 2.5, RISES = .7, SLID = 1;
/** What is struck or scraped outside is heard through the cab's sheet and glass: little above so many Hz. */
const CAB = 1400;
/** How each material sounds. Struck: its ways of ringing (Hz, seconds in which each dies to a third, how loud of the hardest blow); how high the crack of the
 *  hardest blow reaches, Hz; how loud the machine's own thump is beside them. Each blow takes its own numbers, up to a fifth either side. Scraped: where its grinding lies, Hz. */
const SOUNDS: Readonly<Record<Material, { modes: readonly (readonly [number, number, number])[]; crack: number; thump: number; grinds: number }>> = {
  // a large thin panel, as a lorry's body is: its lowest ways of bending lie close together and make no chord (a plate of 1.7 by 1: 1, 1.77, 3.06, 3.23, 4, 4.86, 5.29, 6.94)
  "steel panel": { modes: [[105, .22, .27], [186, .2, .21], [321, .16, .15], [339, .15, .13], [420, .12, .09], [510, .09, .07], [555, .08, .05], [729, .05, .03]], crack: 4000, thump: .45, grinds: 900 },
  // thick steel: few ways, low, and soon still
  "heavy steel": { modes: [[72, .08, .46], [167, .05, .23], [298, .035, .14], [441, .025, .07]], crack: 3000, thump: .7, grinds: 700 },
  // concrete rings at nothing: a dull knock, and the frame
  concrete: { modes: [[64, .03, .37], [121, .02, .13]], crack: 1300, thump: .7, grinds: 450 },
};
/** The machine's own frame, at every blow: a low thump of so many Hz that dies to a third in so many seconds. */
const THUMP = { hertz: 46, dies: .09 };
/** Whoever drives reacts aloud so many seconds after a hard blow, and not again until so many more have passed. */
const REACT = { after: [.2, .35], gap: [8, 12] } as const;
const KEPT = "synergon.driveSound", part = (x: number, most = 1) => Math.min(1, Math.max(0, x / most)), between = ([a, b]: readonly [number, number]) => a + (b - a) * Math.random();

/** The voices in an audio context. What it gives back is told how the run stands, many times a second, or nothing: then it is silent at once. */
export function voices(ctx: BaseAudioContext, sounds: Sounds): (is?: Read) => void {
  const to = (p: AudioParam, value: number, follow = FOLLOW, at = ctx.currentTime) => p.setTargetAtTime(value, at, follow), rate = ctx.sampleRate;
  const gain = (into: AudioNode, value = 0) => { const g = ctx.createGain(); g.gain.value = value; g.connect(into); return g; }, all = gain(ctx.destination);
  const filter = (into: AudioNode, type: BiquadFilterType, hertz: number, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hertz; f.Q.value = q; f.connect(into); return f; };
  const tone = (into: AudioNode, hertz: number, shape?: PeriodicWave) => { const o = ctx.createOscillator(); if (shape) o.setPeriodicWave(shape); else o.type = "sawtooth"; o.frequency.value = hertz; o.connect(into); o.start(); return o; };
  const heap = (seconds: number, of: (t: number) => number) => { const b = ctx.createBuffer(1, seconds * rate, rate), all = b.getChannelData(0); for (let i = 0; i < all.length; i++) all[i] = of(i / rate); return b; };
  const play = (buffer: AudioBuffer, into: AudioNode, loop = false) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = loop; s.connect(into); s.start(); return s; };
  // grains: mostly quiet, now and then a stone
  const grains = heap(3, () => (Math.random() * 2 - 1) ** 3);
  // gravel: many stones that knock and scrape, each a crack of noise of its own colour that is gone in a few thousandths of a second. A tone that fades, however short, is a bubble, and many are a brook
  const gravel = heap(4, () => 0); { const d = gravel.getChannelData(0), many = 4 * STONES;
    for (let n = many; n--;) {
      const big = Math.random() ** 3, at = Math.floor((n + 5 * Math.random()) / many * d.length), long = Math.floor((.0012 + .0045 * big) * 5 * rate), dies = .0012 + .0045 * big, turn = 2 * Math.PI * (3400 - 2300 * big) * (.75 + .5 * Math.random()) / rate, keeps = Math.exp(-turn / 2.2), one = new Float32Array(long); let a = 0, b = 0, most = 1e-9;
      for (let i = 0; i < long; i++) { const x = (Math.random() * 2 - 1) * Math.exp(-i / rate / dies) + 2 * keeps * Math.cos(turn) * a - keeps * keeps * b; b = a; a = x; one[i] = x; most = Math.max(most, Math.abs(x)); }
      const loud = (.06 + .3 * Math.random() ** 3 + .5 * big) / most; for (let i = 0; i < long; i++) d[(at + i) % d.length]! += one[i]! * loud * Math.min(1, (long - i) / 40);
    } }

  // a blow: a crack of noise, the ways of ringing of what is struck, and the machine's own thump, all through the cab; no two alike
  const noise = heap(1, () => Math.random() * 2 - 1), some = (x: number, by = .2) => x * (1 + by * (2 * Math.random() - 1)), cab = filter(all, "lowpass", CAB, .5);
  /** A gain that rises to `to` in `rise` seconds from `at`, and then dies to a third in every `dies`. */
  const swell = (into: AudioNode, at: number, to: number, rise: number, dies: number) => { const g = gain(into); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(to, at + rise); g.gain.setTargetAtTime(0, at + rise, dies); return g; };
  /** One blow at `at`, `hard` of the hardest, on a material. The crack is as short and as bright as the blow is hard; a soft one hardly reaches the higher ways of ringing. */
  function strike(hard: number, made: Material, at: number) {
    const m = SOUNDS[made], out = gain(cab, LOUD.knock * Math.max(.01, hard) ** RISES), low = m.modes[0]![0], long = some(.003 + .012 * hard);
    const crack = ctx.createBufferSource(); crack.buffer = noise; crack.connect(swell(filter(out, "lowpass", some(300 + (m.crack - 300) * hard ** .8, .15)), at, .5, .0007, long / 3)); crack.start(at, .9 * Math.random()); crack.stop(at + 3 * long + .05);
    for (const [hertz, dies, loud] of [...m.modes, [THUMP.hertz, THUMP.dies, m.thump] as const]) { const o = ctx.createOscillator(); o.frequency.value = some(hertz, .03); o.connect(swell(out, at, some(loud, .25) * Math.max(1, hertz / low) ** (-1.2 * (1 - hard)), .002, some(dies, .15))); o.start(at); o.stop(at + 10 * dies); }
  }

  // the engine: a row of beats, every third a little different, twice muffled, less while it works; on each beat a soft clatter
  const beats = ctx.createPeriodicWave(...[Math.cos, Math.sin].map((f) => Float32Array.from({ length: 49 }, (_, k) => !k ? 0 : (k % 3 ? .12 : 1) * (k / 3) ** -.8 * f(k * k / 9))) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]);
  const engine = gain(all), muffled = filter(filter(engine, "lowpass", 400), "lowpass", 160), clatter = gain(all), struck = gain(clatter), beat = tone(muffled, 10, beats); beat.connect(struck.gain);
  const rolls = gain(all), stones = play(grains, filter(rolls, "lowpass", 220), true), slips = gain(all), back = gain(all), horn = gain(all), reeds = filter(horn, "lowpass", 1100);
  const digs = gain(all), heaps = play(gravel, filter(filter(digs, "lowpass", 4200), "highpass", 350), true); play(grains, filter(slips, "bandpass", 600), true); const hiss = play(grains, filter(back, "bandpass", 800, 1.2), true); hiss.connect(filter(struck, "bandpass", 600)); for (const hertz of [400, 503]) tone(reeds, hertz);
  // scraping: steel that grinds along what it touches, as rough as stones, where the material has its grinding, and a low rumble under it
  const scrapes = gain(cab), grinds = filter(scrapes, "bandpass", 600, 1.1), rasp = play(grains, grinds, true); rasp.connect(filter(scrapes, "lowpass", 140));

  let blows: number | undefined, since: number | undefined, winces: number | undefined, quiet = 0, last: Take | undefined;
  return (is) => {
    const now = ctx.currentTime, of = (v: Voice) => sounds[v] ? [is![sounds[v]] ?? 0].flat().at(-1)! : 0; all.gain.cancelScheduledValues(now); if (!is) { to(all.gain, 0, .02); return; }
    to(all.gain, 1); to(all.gain, 0, FOLLOW, now + LEFT);
    const hertz = of("beat"), runs = part(hertz, 25), effort = part(of("effort")); to(beat.frequency, OCTAVE * hertz / 3); to(muffled.frequency, 160 + 180 * effort);
    to(engine.gain, LOUD.beat * runs * (.4 + .6 * effort)); to(clatter.gain, LOUD.clatter * runs * (.35 + .65 * effort));
    const speed = part(of("rolls"), 30); to(stones.playbackRate, .5 + speed); to(rolls.gain, LOUD.rolls * speed ** .7); to(slips.gain, LOUD.slips * part(of("slips") - .3, .5)); to(horn.gain, of("horn") > 0 ? LOUD.horn : 0, .012);
    const heaped = part(of("gravel"), HEAP); to(digs.gain, LOUD.gravel * heaped ** .6, .07); to(heaps.playbackRate, .75 + .3 * heaped);
    since = of("back") < 0 ? since ?? now : undefined; to(back.gain, since !== undefined && (now - since) % PULSE < PULSE / 2 ? LOUD.back : 0, .012);
    const made = sounds.struck ? MATERIALS[Math.round(of("struck"))] ?? "heavy steel" : "heavy steel", slid = part(of("scrapes"), SLID); to(scrapes.gain, LOUD.scrape * slid ** .6); to(rasp.playbackRate, .5 + slid); to(grinds.frequency, SOUNDS[made].grinds);
    const n = of("knock"); if (blows !== undefined && n > blows) strike(sounds.blow ? part(of("blow"), HARD) : .5, made, now); blows = n;
    // after a hard blow whoever drives reacts aloud, a moment later and not again for a while, and never with the same take twice running
    const w = of("wince"); if (winces !== undefined && w > winces && now >= quiet && TAKES.length) { const others = TAKES.filter((t) => t !== last), at = now + between(REACT.after); last = others[Math.floor(Math.random() * others.length)] ?? TAKES[0]!; say(ctx, all, at, last, Math.random); quiet = at + between(REACT.gap); } winces = w;
  };
}

/** The sound of one drive with its switch, `at`, which the key M works too: on at first, and then as it was left. `hear` is told at every picture how the
 *  run stands, or nothing while it waits. Nothing of the browser's audio is touched before the first run goes on. */
export function driveSound(sounds: Sounds): { at: HTMLButtonElement; hear(is?: Read): void; stop(): void } {
  let ctx: AudioContext | undefined, tell: ReturnType<typeof voices> | undefined, rest = 0, plays = false, on = stored(KEPT) !== "off"; const gone = new AbortController();
  const at = button("Sound", () => { on = !on; store(KEPT, on ? "on" : "off"); show(); }, "dr-sound"), show = () => { at.setAttribute("aria-pressed", String(on)); if (!on) hear(); }; at.append(h("kbd", "dr-keys dr-easy", "M"));
  // a browser may want a press of its own before it lets a page sound: then the next one wakes it
  const wake = () => { if (plays && ctx && ctx.state !== "running") void ctx.resume(); };
  function hear(is?: Read) { plays = on && !!is; if (!plays) { tell?.(); return; } if (!ctx) tell = voices(ctx = new AudioContext(), sounds); if (navigator.userActivation?.hasBeenActive ?? true) wake(); tell!(is); clearTimeout(rest); rest = window.setTimeout(() => void ctx?.suspend(), 1000); }
  for (const name of ["keydown", "pointerup"] as const) addEventListener(name, (e) => { wake(); const k = e as KeyboardEvent; if (k.code === "KeyM" && !k.repeat && !k.metaKey && !k.ctrlKey && !k.altKey && !(e.target as Element).closest?.("input, select, textarea")) at.click(); }, { signal: gone.signal });
  show(); return { at, hear, stop() { gone.abort(); clearTimeout(rest); void ctx?.close(); ctx = undefined; } };
}
