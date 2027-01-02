// What a driver hears of a machine that is steered: engine, wheels, gravel, blows, horn and the signal for going back, all made here by the browser's own
// audio from the run's readings. It knows no machine: the simulation names the reading of each voice (Simulation.sounds). It is silent by itself unless
// it is told again and again how the run stands: so a run that waits, a window that is left and a page that hangs are silent, and nobody has to say so.
import type { Read, Simulation, Voice } from "../../shared/simulation.ts";
import { button, h } from "../../packages/bar/dom.ts";
import { store, stored } from "../../packages/bar/dom.ts";

type Sounds = NonNullable<Simulation["sounds"]>;
/** How loud each voice is at its loudest, as a share of what a loudspeaker can: all of it stays in the background, and all at once stay far below 1. */
const LOUD = { beat: .11, clatter: .025, rolls: .12, slips: .12, gravel: .16, knock: .12, horn: .05, back: .06, hum: .02 };
/** The engine is heard an octave below its beat: as a large one that turns slowly, which nobody minds for long. */
const OCTAVE = .5;
/** An electric motor is heard as so many beats in one turn, never lower than a deep hum, Hz; as loud as it gets above so many turns a second. */
const POLES = 8, LOWEST = 55, SPINS = 5;
/** So much gravel on the move is as loud as it gets, kg/s; so many stones are heard in a second of it. */
const HEAP = 6000, STONES = 420;
/** Seconds in which a voice gets two thirds of the way to where it should be: no jump is heard; after which all is silent if nothing more is told; one sound of the signal and its pause. */
const FOLLOW = .04, LEFT = .25, PULSE = 1;
const KEPT = "synergon.driveSound", part = (x: number, most = 1) => Math.min(1, Math.max(0, x / most));

/** The voices in an audio context. What it gives back is told how the run stands, many times a second, or nothing: then it is silent at once. */
export function voices(ctx: BaseAudioContext, sounds: Sounds): (is?: Read) => void {
  const to = (p: AudioParam, value: number, follow = FOLLOW, at = ctx.currentTime) => p.setTargetAtTime(value, at, follow), rate = ctx.sampleRate;
  const gain = (into: AudioNode, value = 0) => { const g = ctx.createGain(); g.gain.value = value; g.connect(into); return g; }, all = gain(ctx.destination);
  const filter = (into: AudioNode, type: BiquadFilterType, hertz: number, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hertz; f.Q.value = q; f.connect(into); return f; };
  const tone = (into: AudioNode, hertz: number, shape?: PeriodicWave) => { const o = ctx.createOscillator(); if (shape) o.setPeriodicWave(shape); else o.type = "sawtooth"; o.frequency.value = hertz; o.connect(into); o.start(); return o; };
  const heap = (seconds: number, of: (t: number) => number) => { const b = ctx.createBuffer(1, seconds * rate, rate), all = b.getChannelData(0); for (let i = 0; i < all.length; i++) all[i] = of(i / rate); return b; };
  const play = (buffer: AudioBuffer, into: AudioNode, loop = false) => { const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = loop; s.connect(into); s.start(); return s; };
  // grains: mostly quiet, now and then a stone
  const grains = heap(3, () => (Math.random() * 2 - 1) ** 3), wave = (hertz: number, t: number, dies: number) => Math.sin(2 * Math.PI * hertz * t) * Math.exp(-t / dies);
  // gravel: many stones that knock and scrape, each a crack of noise of its own colour that is gone in a few thousandths of a second. A tone that fades, however short, is a bubble, and many are a brook
  const gravel = heap(4, () => 0); { const d = gravel.getChannelData(0), many = 4 * STONES;
    for (let n = many; n--;) {
      const big = Math.random() ** 3, at = Math.floor((n + 5 * Math.random()) / many * d.length), long = Math.floor((.0012 + .0045 * big) * 5 * rate), dies = .0012 + .0045 * big, turn = 2 * Math.PI * (3400 - 2300 * big) * (.75 + .5 * Math.random()) / rate, keeps = Math.exp(-turn / 2.2), one = new Float32Array(long); let a = 0, b = 0, most = 1e-9;
      for (let i = 0; i < long; i++) { const x = (Math.random() * 2 - 1) * Math.exp(-i / rate / dies) + 2 * keeps * Math.cos(turn) * a - keeps * keeps * b; b = a; a = x; one[i] = x; most = Math.max(most, Math.abs(x)); }
      const loud = (.06 + .3 * Math.random() ** 3 + .5 * big) / most; for (let i = 0; i < long; i++) d[(at + i) % d.length]! += one[i]! * loud * Math.min(1, (long - i) / 40);
    } }
  const blow = heap(.5, (t) => Math.min(1, t / .002) * (1 - t / .5) * (.5 * wave(75, t, .09) + .25 * wave(310, t, .06) + .15 * wave(870, t, .04) + .1 * wave(1460, t, .03)));

  // the engine: a row of beats, every third a little different, twice muffled, less while it works; on each beat a soft clatter
  const beats = ctx.createPeriodicWave(...[Math.cos, Math.sin].map((f) => Float32Array.from({ length: 49 }, (_, k) => !k ? 0 : (k % 3 ? .12 : 1) * (k / 3) ** -.8 * f(k * k / 9))) as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>]);
  const engine = gain(all), muffled = filter(filter(engine, "lowpass", 400), "lowpass", 160), clatter = gain(all), struck = gain(clatter), beat = tone(muffled, 10, beats); beat.connect(struck.gain);
  const rolls = gain(all), stones = play(grains, filter(rolls, "lowpass", 220), true), slips = gain(all), back = gain(all), horn = gain(all), reeds = filter(horn, "lowpass", 1100);
  const digs = gain(all), heaps = play(gravel, filter(filter(digs, "lowpass", 4200), "highpass", 350), true); play(grains, filter(slips, "bandpass", 600), true); const hiss = play(grains, filter(back, "bandpass", 800, 1.2), true); hiss.connect(filter(struck, "bandpass", 600)); for (const hertz of [400, 503]) tone(reeds, hertz);

  // an electric motor: a soft tone with little above it, and only for a machine that has one
  const motor = sounds.hum ? gain(all) : undefined, hum = motor && tone(filter(motor, "lowpass", 1800), LOWEST, ctx.createPeriodicWave(new Float32Array(7), Float32Array.of(0, 1, .22, .07, 0, 0, .06)));

  let blows: number | undefined, since: number | undefined;
  return (is) => {
    const now = ctx.currentTime, of = (v: Voice) => sounds[v] ? [is![sounds[v]] ?? 0].flat().at(-1)! : 0; all.gain.cancelScheduledValues(now); if (!is) { to(all.gain, 0, .02); return; }
    to(all.gain, 1); to(all.gain, 0, FOLLOW, now + LEFT);
    const hertz = of("beat"), runs = part(hertz, 25), effort = part(of("effort")); to(beat.frequency, OCTAVE * hertz / 3); to(muffled.frequency, 160 + 180 * effort);
    to(engine.gain, LOUD.beat * runs * (.4 + .6 * effort)); to(clatter.gain, LOUD.clatter * runs * (.35 + .65 * effort));
    const speed = part(of("rolls"), 30); to(stones.playbackRate, .5 + speed); to(rolls.gain, LOUD.rolls * speed ** .7); to(slips.gain, LOUD.slips * part(of("slips") - .3, .5)); to(horn.gain, of("horn") > 0 ? LOUD.horn : 0, .012);
    const heaped = part(of("gravel"), HEAP); to(digs.gain, LOUD.gravel * heaped ** .6, .07); to(heaps.playbackRate, .75 + .3 * heaped);
    if (motor && hum) { const spin = Math.abs(of("hum")); to(hum.frequency, Math.max(LOWEST, POLES * spin)); to(motor.gain, LOUD.hum * part(spin, SPINS) * (.35 + .65 * effort), .06); }
    since = of("back") < 0 ? since ?? now : undefined; to(back.gain, since !== undefined && (now - since) % PULSE < PULSE / 2 ? LOUD.back : 0, .012);
    const n = of("knock"); if (blows !== undefined && n > blows) play(blow, gain(all, LOUD.knock)); blows = n;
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
  for (const name of ["keydown", "pointerup"] as const) addEventListener(name, (e) => { wake(); const k = e as KeyboardEvent; if (k.code === "KeyM" && !document.querySelector("dialog[open]") && !k.repeat && !k.metaKey && !k.ctrlKey && !k.altKey && !(e.target as Element).closest?.("input, select, textarea")) at.click(); }, { signal: gone.signal });
  show(); return { at, hear, stop() { gone.abort(); clearTimeout(rest); void ctx?.close(); ctx = undefined; } };
}
