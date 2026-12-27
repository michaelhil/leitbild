// What is heard of a train on a told line (./bodies.ts) by who is in it or behind it, made by the browser's own audio: rolling, motors and gears while they pull or brake, the brake's air, air
// conditioning, the horn, its bogies knocking over gaps in the rails, another train that goes by. How it runs says how it sounds; the tones of its motors come from its component's facts, and a train without them has none. `mix` says what sounds how loud; the rest plays it.
// Like the machines' voices (viewer/src/drive-sound.ts) it is silent by itself unless it is told again and again how the train runs.

/** What its component says of its motors: tone of the gears and frequency of the motors' current, Hz for each km/h; what makes that current switches so often, Hz. */
export interface Hums { gear?: number; current?: number; switches?: number }
/** The tones of motors that turn a wheel so large, m, through a gear so many times quicker; nothing where a fact is missing. */
export function humsOf({ wheel, ratio, teeth, poles, switches }: { wheel?: number; ratio?: number; teeth?: number; poles?: number; switches?: number }): Hums {
  const turns = wheel && ratio ? ratio / (Math.PI * wheel * 3.6) : undefined; return { ...(turns && teeth ? { gear: turns * teeth } : {}), ...(turns && poles ? { current: turns * poles / 2 } : {}), ...(switches ? { switches } : {}) };
}
export interface Heard { /** m/s */ speed: number; /** -1 full brake, 1 full power. */ pull: number; inside: boolean; horn?: boolean; /** It is in a tunnel: louder for who is in it, and hardly heard by who stands on the hill over it. */ tunnel?: boolean; /** Another train near by: m/s, and how far it is from who hears it, m. */ other?: { speed: number; off: number }; /** Bogies that ran over a gap since the last word: how far each is from who hears it, m. */ knocks?: readonly number[] }
/** dB(A): what is as loud as this is drawn at LOUD of what a loudspeaker can; all else by its distance to it. */ const REF = 72, LOUD = .27;
export const share = (dB: number) => LOUD * 10 ** ((dB - REF) / 20), part = (x: number, most = 1) => Math.min(1, Math.max(0, x / most));
/** Two notes of the horn, Hz: what the European rule gives. Air conditioning, dB(A); rolling at 80 km/h, dB(A), and how much more at ten times that. */
const HORN = [370, 660] as const, AIR = { inside: 52, outside: 50 }, ROLLS = { inside: [57, 30], outside: [58, 30] } as const;
/** dB: how much louder the wheels are in a tunnel to who is in the train; what is left of all of it for who is over the hill. A train that goes by at 80 km/h so many m off, dB(A), and how much less of it comes through the wall; no louder than so. A bogie on a gap at 80 km/h, right under who hears it, dB(A). */
const WALLS = 4, HILL = .1, BY = { inside: 57, outside: 66, off: 7.5, most: 71 }, KNOCK = { inside: 74, outside: 75 } as const;
/** m from which on a gap under a bogie is not heard; m between the two axles of one. */ const EAR = 70, AXLES = 2.6;
/** Between two sleepers, m. */ const SLEEPERS = .6;
export interface Mix { /** Loudness of the air conditioning, of the horn, and of the brakes that rub at a walk. */ hush: number; horn: number; rubs: number; /** Rolling: its low, middle and high part; how often a sleeper passes, Hz. */ rolls: readonly [number, number, number]; sleepers: number; /** Loudness of the train that goes by; of each bogie on a gap, and s between its two axles. */ other: number; knocks: readonly (readonly [number, number])[]; /** Each tone, Hz, and how loud: always the same number of them. */ tones: readonly (readonly [number, number])[] }
/** Louder by thirty decibels at ten times the speed. */ const quick = (kmh: number) => 30 * Math.log10(Math.max(1, kmh) / 80);
export function mix(is: Heard, hums: Hums = {}): Mix { const m = own(is, hums), by = is.other, dB = by ? (is.inside ? BY.inside : BY.outside) + quick(by.speed * 3.6) - 15 * Math.log10(Math.max(3, by.off) / BY.off) : 0, l = by && by.speed > .3 ? share(Math.min(BY.most, dB)) : 0; return { ...m, other: is.tunnel && !is.inside ? l * HILL : l }; }
function own({ speed, pull, inside, horn, tunnel, knocks = [] }: Heard, hums: Hums): Omit<Mix, "other"> {
  const kmh = Math.abs(speed) * 3.6, [at80, more] = inside ? ROLLS.inside : ROLLS.outside, hill = tunnel && !inside ? HILL : 1, rolling = kmh < 1 ? 0 : hill * share(at80 + more * Math.log10(kmh / 80) + (tunnel && inside ? WALLS : 0)), works = part(Math.abs(pull)) * (pull < 0 ? part(kmh - 5, 10) : 1), f = (hums.current ?? 0) * kmh, s = hums.switches ?? 0, g = (hums.gear ?? 0) * kmh;
  // the motors pull from a stand and brake until a walk; their current sings at the start and is gone under the rolling; the gears are heard with the pull, more the faster they turn
  const sings = s ? hill * share(inside ? 40 : 46) * works * part(80 - kmh, 50) : 0, gears = g ? hill * share((inside ? 46 : 54) + 10 * part(kmh, 120)) * works ** .7 * part(kmh, 12) : 0;
  return { hush: hill * share(inside ? AIR.inside : AIR.outside), horn: horn ? hill * share(inside ? 67 : 71) : 0, rubs: pull < -.05 && kmh > .3 ? hill * share(inside ? 50 : 60) * part(12 - kmh, 8) * part(-pull, .4) : 0,
    rolls: [rolling, rolling * (.25 + .5 * part(kmh, 160)), rolling * (inside ? .1 : .4) * part(kmh - 40, 160)], sleepers: Math.abs(speed) / SLEEPERS,
    knocks: kmh < 1 ? [] : knocks.filter((off) => off < EAR).map((off) => [hill * share((inside ? KNOCK.inside : KNOCK.outside) + quick(kmh) / 2 - 20 * Math.log10(1 + off / 10)), AXLES / Math.abs(speed)]),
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
  const hush = band(330, "bandpass", .5, 3.4, 0), beat = gain(all, 1), low = gain(beat); hiss(filter(gain(low, 4.6), "lowpass", 210), 1); const middle = band(620, "bandpass", .6, 2.6, 2), high = band(1500, "bandpass", .7, 1.9, 3), rubs = band(900, "bandpass", 1.4, 3, 4), other = band(480, "bandpass", .45, 2.8, 2.5), thuds = filter(all, "lowpass", 420), puffs = filter(all, "highpass", 1400);
  const depth = gain(beat.gain, .16), sleeper = tone(depth, 1), horn = gain(all), reeds = filter(horn, "lowpass", 2600); for (const h of HORN) tone(gain(reeds, .5), h, "sawtooth");
  const sung = mix({ speed: 0, pull: 0, inside: true }).tones.map(() => { const g = gain(all); return { g, o: tone(g, 100) }; }); let pull: number | undefined, puffed = -1;
  const puff = (long: number, loud: number) => { const now = ctx.currentTime, g = gain(puffs), s = ctx.createBufferSource(); s.buffer = noise; s.connect(g); g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(loud, now + .03); g.gain.setTargetAtTime(0, now + .03, long / 4); s.start(now, Math.random() * 3); s.stop(now + long * 1.8); s.onended = () => g.disconnect(); };
  const thud = (at: number, loud: number) => { const g = gain(thuds), s = ctx.createBufferSource(); s.buffer = noise; s.connect(g); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * 3, at + .004); g.gain.setTargetAtTime(0, at + .004, .028); s.start(at, Math.random() * 3); s.stop(at + .25); s.onended = () => g.disconnect(); };
  return (is) => {
    const now = ctx.currentTime; all.gain.cancelScheduledValues(now); if (!is) { to(all.gain, 0, .03); pull = undefined; return; } to(all.gain, 1); to(all.gain, 0, .08, now + LEFT);
    const m = mix(is, hums()); to(hush.gain, m.hush); to(low.gain, m.rolls[0], .15); to(middle.gain, m.rolls[1], .15); to(high.gain, m.rolls[2], .15); to(sleeper.frequency, Math.max(.5, m.sleepers)); to(rubs.gain, m.rubs, .1); to(horn.gain, m.horn, m.horn ? .02 : .05); to(other.gain, m.other, .1); for (const [loud, apart] of m.knocks) { thud(now + .005, loud); if (apart < 1) thud(now + .005 + apart, loud * .9); }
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
