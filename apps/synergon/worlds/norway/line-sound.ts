// What is heard of a train on a told line (./bodies.ts) by who is in it or behind it, made by the browser's own audio: rolling, motors and gears while they pull or brake, the brake's air, air
// conditioning, the horn. How it runs says how it sounds; the tones of its motors come from its component's facts, and a train without them has none. `mix` says what sounds how loud; the rest plays it.
// Like the machines' voices (viewer/src/drive-sound.ts) it is silent by itself unless it is told again and again how the train runs.

/** What its component says of its motors: tone of the gears and frequency of the motors' current, Hz for each km/h; what makes that current switches so often, Hz. */
export interface Hums { gear?: number; current?: number; switches?: number }
/** The tones of motors that turn a wheel so large, m, through a gear so many times quicker; nothing where a fact is missing. */
export function humsOf({ wheel, ratio, teeth, poles, switches }: { wheel?: number; ratio?: number; teeth?: number; poles?: number; switches?: number }): Hums {
  const turns = wheel && ratio ? ratio / (Math.PI * wheel * 3.6) : undefined; return { ...(turns && teeth ? { gear: turns * teeth } : {}), ...(turns && poles ? { current: turns * poles / 2 } : {}), ...(switches ? { switches } : {}) };
}
export interface Heard { /** m/s */ speed: number; /** -1 full brake, 1 full power. */ pull: number; inside: boolean; horn?: boolean }
/** dB(A): what is as loud as this is drawn at LOUD of what a loudspeaker can; all else by its distance to it. */ const REF = 72, LOUD = .27;
export const share = (dB: number) => LOUD * 10 ** ((dB - REF) / 20), part = (x: number, most = 1) => Math.min(1, Math.max(0, x / most));
/** Two notes of the horn, Hz: what the European rule gives. Air conditioning, dB(A); rolling at 80 km/h, dB(A), and how much more at ten times that. */
const HORN = [370, 660] as const, AIR = { inside: 52, outside: 50 }, ROLLS = { inside: [57, 30], outside: [58, 30] } as const;
/** Between two sleepers, m. */ const SLEEPERS = .6;
export interface Mix { /** Loudness of the air conditioning, of the horn, and of the brakes that rub at a walk. */ hush: number; horn: number; rubs: number; /** Rolling: its low, middle and high part; how often a sleeper passes, Hz. */ rolls: readonly [number, number, number]; sleepers: number; /** Each tone, Hz, and how loud: always the same number of them. */ tones: readonly (readonly [number, number])[] }
export function mix({ speed, pull, inside, horn }: Heard, hums: Hums = {}): Mix {
  const kmh = Math.abs(speed) * 3.6, [at80, more] = inside ? ROLLS.inside : ROLLS.outside, rolling = kmh < 1 ? 0 : share(at80 + more * Math.log10(kmh / 80)), works = part(Math.abs(pull)) * (pull < 0 ? part(kmh - 5, 10) : 1), f = (hums.current ?? 0) * kmh, s = hums.switches ?? 0, g = (hums.gear ?? 0) * kmh;
  // the motors pull from a stand and brake until a walk; their current sings at the start and is gone under the rolling; the gears are heard with the pull, more the faster they turn
  const sings = s ? share(inside ? 40 : 46) * works * part(80 - kmh, 50) : 0, gears = g ? share((inside ? 46 : 54) + 10 * part(kmh, 120)) * works ** .7 * part(kmh, 12) : 0;
  return { hush: share(inside ? AIR.inside : AIR.outside), horn: horn ? share(inside ? 67 : 71) : 0, rubs: pull < -.05 && kmh > .3 ? share(inside ? 50 : 60) * part(12 - kmh, 8) * part(-pull, .4) : 0,
    rolls: [rolling, rolling * (.25 + .5 * part(kmh, 160)), rolling * (inside ? .1 : .4) * part(kmh - 40, 160)], sleepers: Math.abs(speed) / SLEEPERS,
    tones: [[s - f, sings], [s + f, sings], [s - 3 * f, sings * .5], [s + 3 * f, sings * .5], [g, gears], [2 * g, gears * .4], [2 * f, f ? gears * .5 : 0]] };
}
/** The brake's air between two moments: "on" for a short hiss when more brake is asked for, "off" for a long sigh when it lets go. */
export const air = (was: number, is: number) => is < -.02 && was - is > .08 ? "on" as const : was < -.05 && is >= -.02 ? "off" as const : undefined;

/** Seconds in which a voice gets most of the way to where it should be; after which all is silent if nothing more is told; between two sounds of the air. */ const FOLLOW = .06, LEFT = .4, AGAIN = .35;
/** The voices in an audio context: told many times a second how the train runs, or nothing, and then silent at once. */
export function voices(ctx: BaseAudioContext, hums: () => Hums): (is?: Heard) => void {
  const to = (p: AudioParam, value: number, follow = FOLLOW, at = ctx.currentTime) => p.setTargetAtTime(value, at, follow), gain = (into: AudioNode | AudioParam, value = 0) => { const g = ctx.createGain(); g.gain.value = value; g.connect(into as AudioNode); return g; }, all = gain(ctx.destination);
  const filter = (into: AudioNode, type: BiquadFilterType, hertz: number, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hertz; f.Q.value = q; f.connect(into); return f; };
  const tone = (into: AudioNode, hertz: number, type: OscillatorType = "sine") => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hertz; o.connect(into); o.start(); return o; };
  const noise = ctx.createBuffer(1, 5 * ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 1.7;
  const hiss = (into: AudioNode, from = 0) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(into); s.start(0, from); return s; };
  // what the filters leave of the noise is made up for, so that each band alone is about as loud as its share says
  const band = (hertz: number, type: BiquadFilterType, q: number, up: number, from: number) => { const g = gain(all); hiss(filter(gain(g, up), type, hertz, q), from); return g; };
  const hush = band(330, "bandpass", .5, 3.4, 0), beat = gain(all, 1), low = gain(beat); hiss(filter(gain(low, 4.6), "lowpass", 210), 1); const middle = band(620, "bandpass", .6, 2.6, 2), high = band(1500, "bandpass", .7, 1.9, 3), rubs = band(900, "bandpass", 1.4, 3, 4), puffs = filter(all, "highpass", 1400);
  const depth = gain(beat.gain, .16), sleeper = tone(depth, 1), horn = gain(all), reeds = filter(horn, "lowpass", 2600); for (const h of HORN) tone(gain(reeds, .5), h, "sawtooth");
  const sung = mix({ speed: 0, pull: 0, inside: true }).tones.map(() => { const g = gain(all); return { g, o: tone(g, 100) }; }); let pull: number | undefined, puffed = -1;
  const puff = (long: number, loud: number) => { const now = ctx.currentTime, g = gain(puffs), s = ctx.createBufferSource(); s.buffer = noise; s.connect(g); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(loud, now + .03); g.gain.setTargetAtTime(0, now + .03, long / 4); s.start(now, Math.random() * 3); s.stop(now + long * 1.8); s.onended = () => g.disconnect(); };
  return (is) => {
    const now = ctx.currentTime; all.gain.cancelScheduledValues(now); if (!is) { to(all.gain, 0, .03); pull = undefined; return; } to(all.gain, 1); to(all.gain, 0, .08, now + LEFT);
    const m = mix(is, hums()); to(hush.gain, m.hush); to(low.gain, m.rolls[0], .15); to(middle.gain, m.rolls[1], .15); to(high.gain, m.rolls[2], .15); to(sleeper.frequency, Math.max(.5, m.sleepers)); to(rubs.gain, m.rubs, .1); to(horn.gain, m.horn, m.horn ? .02 : .05);
    m.tones.forEach(([hertz, loud], k) => { to(sung[k]!.o.frequency, Math.max(20, Math.min(9000, hertz))); to(sung[k]!.g.gain, hertz > 20 ? loud : 0); });
    const what = pull === undefined || now - puffed < AGAIN ? undefined : air(pull, is.pull); if (what || pull === undefined || now - puffed >= AGAIN) pull = is.pull; if (what) { puffed = now; puff(what === "on" ? .3 : 1.2, share(is.inside ? 56 : 64)); }
  };
}
/** Voices of a kind for as long as they are told of something. Nothing of the browser's audio is touched before the first word that something sounds; a browser that wants a press of its own first gets it with the next one. */
export class Sound<T> {
  private ctx?: AudioContext; private tell?: (is?: T) => void; private rest = 0; private plays = false;
  constructor(private readonly voices: (ctx: AudioContext) => (is?: T) => void) { for (const name of ["keydown", "pointerup"] as const) globalThis.addEventListener?.(name, () => this.wake(), true); }
  private wake() { if (this.plays && this.ctx && this.ctx.state !== "running") void this.ctx.resume(); }
  /** How it is at this picture, or nothing: silent. */
  hear(is?: T) {
    this.plays = !!is; if (!is) { this.tell?.(); return; } if (!this.ctx) this.tell = this.voices(this.ctx = new AudioContext()); this.wake(); this.tell!(is);
    clearTimeout(this.rest); this.rest = window.setTimeout(() => { this.plays = false; void this.ctx?.suspend(); }, 1500);
  }
}
/** The sound of the page's ride. */
export class LineSound {
  private hums: Hums = {}; private readonly sound = new Sound<Heard>((ctx) => voices(ctx, () => this.hums));
  hear(is?: Heard, hums: Hums = {}) { if (is) this.hums = hums; this.sound.hear(is); }
}
