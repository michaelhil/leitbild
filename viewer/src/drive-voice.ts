// The operator's reaction to a hard hit: a breath in through his teeth, made here from noise, with no recording. Every number is in BREATH, with
// its reason; a take (TAKES) changes a few of them, and say() plays a take a little differently every time. The spoken word ("Oi!", "Å nei") was
// deferred by the owner on 2026-12-17 ("keep it simple"); the wiki says why and how it could be made (wiki/50-implementation/sound-and-voice.md).

/** What a take sets of the breath. Seconds: it has `begins` of its strength at `rise`, all of it at `full`, holds it until `hold`, then dies away with time
 *  constant `fall`. Hz: the hiss's centre at the start and after `glide` seconds (the air gets faster, so the hiss higher). */
export interface Breath { rise: number; full: number; hold: number; fall: number; from: number; to: number; glide: number }
/** One reaction. `word` is what is said after the breath: "" for a breath only, the only kind there is for now. */
export interface Take { id: string; word: string; breath: Breath }

/** The breath through the teeth: a hiss of noise, coloured like a man's "s", drawn in quickly and let go. Left out of the wiki's first recipe because they
 *  change nothing one hears: its "air" band (at most 1.6 dB anywhere from 3 to 12 kHz, less than two plays differ) and its whistle (at −16 dB it lies 3 dB
 *  under the hiss in its own critical band, at the edge of hearing). The cab's echo belongs to everything heard in the cab, not to the breath. */
const BREATH = {
  /** The wiki's recipe: up to 0.6 of its strength in 30 ms, all of it at 160 ms, held to 260 ms, gone with a time constant of 45 ms; the centre glides
   *  from 4.8 to 5.6 kHz in the first 250 ms. A man's "s" peaks at about 4 to 6.4 kHz (men lower than the pooled ~7 kHz of Jongman, Wayland & Wong 2000,
   *  JASA 108:1252). A breath has no pitch, so its colour and its course in time are all there is to get right. */
  plain: { rise: .03, full: .16, hold: .26, fall: .045, from: 4800, to: 5600, glide: .25 } satisfies Breath,
  /** The strength it has at `rise`: a sharp start that then fills out, as air drawn in through a narrow gap does. */
  begins: .6,
  /** Below `low` and above `high` the hiss is cut: the breath is all teeth, no throat and no glitter (12 dB less at 1 kHz, 8 dB less at 12 kHz). Q of
   *  both: plain, no bump of their own. */
  low: 2000, high: 9000, edgeQ: .7,
  /** How sharp the hiss is: a band about 3.5 kHz wide at 4.8 kHz, as broad as a fricative's peak. */
  hissQ: 1.4,
  /** The teeth parting: a "ts" 4 ms long through 2.5 kHz (Q 1.5, a click is broad), 3 dB below the hiss at its strongest. */
  ts: .004, tsHz: 2500, tsQ: 1.5, tsLevel: .7,
  /** A breath is never even: its strength trembles ±10 % at 9 to 12 times a second (an ear notices ±5 % at that rate: Viemeister 1979, JASA 66:1364). */
  tremble: .1, trembleHz: [9, 12],
  /** It is cut where it is 40 dB down (a factor 100), and its last 15 ms fade out, so it ends without a step. */
  gone: 100, taper: .015,
  /** At its loudest, as a share of what a loudspeaker can, written so by say() (its `out` passes it unchanged): 6 dB under the hardest blow (0.15 in
   *  drive-sound.ts), so it is the man in the cab, not an event. Nothing else in the cab sounds at 5 kHz, so it stays clear above the engine. */
  level: .075,
  /** Every time different: ±20 % in each of its times, ±8 % in its frequencies (the wiki's recipe), and up to 1.5 dB softer. */
  vary: { times: .2, hertz: .08, softer: .16 },
} as const;

/** The takes: a quick wince, the plain breath, and a slow one drawn in deeper. */
export const TAKES: readonly Take[] = [
  // shorter by about a third and a little higher (faster air), still inside a man's "s"
  { id: "breath-quick", word: "", breath: { ...BREATH.plain, rise: .02, full: .11, hold: .18, fall: .035, from: 5100, to: 5900, glide: .16 } },
  { id: "breath-plain", word: "", breath: BREATH.plain },
  // longer by about a third and lower (slower air)
  { id: "breath-slow", word: "", breath: { ...BREATH.plain, rise: .04, full: .21, hold: .34, fall: .06, from: 4400, to: 5200, glide: .3 } },
];

type Kind = "lowpass" | "highpass" | "bandpass";
/** A filter as Web Audio's (the Audio EQ Cookbook of R. Bristow-Johnson; a band is at 0 dB at its centre), one sample at a time; its frequency may move. */
function filter(kind: Kind, q: number, rate: number): (x: number, hertz: number) => number {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x, hertz) => {
    const w = 2 * Math.PI * hertz / rate, c = Math.cos(w), a = Math.sin(w) / (2 * q);
    const b0 = kind === "bandpass" ? a : kind === "lowpass" ? (1 - c) / 2 : (1 + c) / 2, b1 = kind === "bandpass" ? 0 : kind === "lowpass" ? 1 - c : -1 - c, b2 = kind === "bandpass" ? -a : b0;
    const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; return y;
  };
}
const most = (d: Float32Array) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-30);

/** The samples of one take at this rate, different with every `rnd` (0..1). */
export function breath(take: Take, rate: number, rnd: () => number): Float32Array {
  const B = BREATH, b = take.breath, some = (x: number, by: number) => x * (1 + by * (2 * rnd() - 1)), T = (x: number) => some(x, B.vary.times);
  const rise = T(b.rise), full = T(b.full), hold = T(b.hold), fall = T(b.fall), glide = T(b.glide), k = some(1, B.vary.hertz);
  const trembles = 2 * Math.PI * (B.trembleHz[0] + (B.trembleHz[1] - B.trembleHz[0]) * rnd()), shift = 2 * Math.PI * rnd();
  const length = hold + fall * Math.log(B.gone), n = Math.ceil(length * rate), hiss = new Float32Array(n), ts = new Float32Array(n), out = new Float32Array(n);
  const low = filter("highpass", B.edgeQ, rate), band = filter("bandpass", B.hissQ, rate), high = filter("lowpass", B.edgeQ, rate), teeth = filter("bandpass", B.tsQ, rate);
  for (let i = 0; i < n; i++) {
    const t = i / rate, air = 2 * rnd() - 1;
    hiss[i] = high(band(low(air, k * B.low), k * (b.from + (b.to - b.from) * Math.min(1, t / glide))), k * B.high);
    ts[i] = teeth(t < B.ts ? air * Math.sin(Math.PI * t / B.ts) ** 2 : 0, k * B.tsHz);
  }
  const tsGain = B.tsLevel * most(hiss) / most(ts);
  for (let i = 0; i < n; i++) {
    const t = i / rate, shape = t < rise ? B.begins * t / rise : t < full ? B.begins + (1 - B.begins) * (t - rise) / (full - rise) : t < hold ? 1 : Math.exp(-(t - hold) / fall);
    out[i] = hiss[i]! * shape * (1 + B.tremble * Math.sin(trembles * t + shift)) * Math.sin(Math.PI / 2 * Math.min(1, (length - t) / B.taper)) ** 2 + tsGain * ts[i]!;
  }
  const scale = B.level * (1 - B.vary.softer * rnd()) / most(out); for (let i = 0; i < n; i++) out[i]! *= scale; return out;
}

/** Schedules the take on `out` from time `when` (seconds, ctx time); returns how long it lasts, in seconds. `rnd` gives 0..1. */
export function say(ctx: BaseAudioContext, out: AudioNode, when: number, take: Take, rnd: () => number): number {
  const d = breath(take, ctx.sampleRate, rnd), buffer = ctx.createBuffer(1, d.length, ctx.sampleRate), s = ctx.createBufferSource(); buffer.getChannelData(0).set(d);
  s.buffer = buffer; s.connect(out); s.onended = () => s.disconnect(); s.start(when); return d.length / ctx.sampleRate;
}
