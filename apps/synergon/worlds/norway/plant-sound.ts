// What is heard of a crushing plant (./plant.ts) by whoever is near it, made by the browser's own audio: crushers rumble and crack, screens shake, belts run with stone on them. `heard` says how
// loud each kind is at a place and from which side; the rest plays it. It is quieter than such a plant is, and silent by itself unless it is told again and again who hears it.
import { button, h, store, stored } from "../../packages/bar/dom.ts"; import { Sound, share } from "./line-sound.ts"; import type { PlantFile } from "./plant.ts";

type P3 = readonly [number, number, number];
export type Kind = "crush" | "shake" | "run";
/** One that is heard, along a line in the place's own frame. */ export interface Noise { kind: Kind; from: P3; to: P3 }
/** Loudness and side of each kind, -1 all to the left, 1 all to the right. */ export type Heard = Readonly<Record<Kind, { loud: number; side: number }>>;
/** dB(A) 10 m from one: more than 20 less than beside a real one. */ const AT_TEN: Record<Kind, number> = { crush: 66, shake: 62, run: 48 };
/** m: nobody hears it louder than from here; and from here on it dies away, until nothing is left at the second. */ const NEAREST = 4, FAR = [250, 450] as const;
/** What of a thing is heard, m over its foot. */ const OF: Readonly<Record<string, Kind | undefined>> = { crusher: "crush", cone: "crush", screen: "shake", sieve: "shake", house: "shake" }, HIGH = 2.5;
export const noises = ({ belts, things }: PlantFile): Noise[] => [...things.flatMap(({ is, at, low }) => { const kind = OF[is], p: P3 = [...at, low + HIGH]; return kind ? [{ kind, from: p, to: p }] : []; }), ...belts.filter((b) => !b.empty).map(({ from, to }) => ({ kind: "run" as const, from, to }))];
/** At a place, by somebody who looks along `ahead` (flat). */
export function heard(all: readonly Noise[], [x, y, z]: P3, ahead: readonly [number, number]): Heard {
  const flat = Math.hypot(...ahead) || 1, right = [ahead[1] / flat, -ahead[0] / flat] as const, sum = { crush: [0, 0], shake: [0, 0], run: [0, 0] } as Record<Kind, [number, number]>;
  for (const { kind, from: a, to: b } of all) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, u = l ? Math.max(0, Math.min(1, ((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l)) : 0, to = [a[0] + u * d[0] - x, a[1] + u * d[1] - y, a[2] + u * d[2] - z] as const, off = Math.hypot(...to); if (off >= FAR[1]) continue;
    const power = (share(AT_TEN[kind]) * 10 / Math.max(NEAREST, off) * Math.min(1, (FAR[1] - off) / (FAR[1] - FAR[0]))) ** 2, s = sum[kind]; s[0] += power; s[1] += power * (to[0] * right[0] + to[1] * right[1]) / Math.max(NEAREST, off);
  }
  const of = (k: Kind) => ({ loud: Math.sqrt(sum[k][0]), side: sum[k][0] ? sum[k][1] / sum[k][0] : 0 }); return { crush: of("crush"), shake: of("shake"), run: of("run") };
}

/** s in which it follows; after which it is silent if nothing more is told. */ const FOLLOW = .12, LEFT = .4;
/** The voices in an audio context: told many times a second what is heard, or nothing, and then silent at once. */
export function voices(ctx: BaseAudioContext): (is?: Heard) => void {
  const rate = ctx.sampleRate, gain = (into: AudioNode | AudioParam, value: number) => { const g = ctx.createGain(); g.gain.value = value; g.connect(into as AudioNode); return g; }, all = gain(ctx.destination, 0);
  const filter = (into: AudioNode, type: BiquadFilterType, hertz: number, q = .7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hertz; f.Q.value = q; f.connect(into); return f; };
  const heap = (seconds: number, fill: (d: Float32Array) => void) => { const b = ctx.createBuffer(1, seconds * rate, rate); fill(b.getChannelData(0)); return b; }, play = (b: AudioBuffer, into: AudioNode, from = 0) => { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(into); s.start(0, from); };
  const noise = heap(5, (d) => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 1.7; });
  // stone that breaks: cracks at any moment, each a short burst that dies away, a few of them much stronger
  const cracks = heap(6, (d) => { for (let n = 6 * 22; n--;) { const at = Math.floor(Math.random() * d.length), loud = .25 + .75 * Math.random() ** 4, dies = (.004 + .02 * Math.random()) * rate; for (let i = 0; i < dies * 6; i++) d[(at + i) % d.length]! += (Math.random() * 2 - 1) * loud * Math.exp(-i / dies) * Math.min(1, i / 12); } });
  const beat = (into: AudioNode, hertz: number, deep: number) => { const g = gain(into, 1), o = ctx.createOscillator(); o.frequency.value = hertz; o.connect(gain(g.gain, deep)); o.start(); return g; };
  const voice = () => { const side = ctx.createStereoPanner(); side.connect(all); return { side: side.pan, loud: gain(side, 0) }; }, crush = voice(), shake = voice(), run = voice();
  play(noise, filter(beat(gain(crush.loud, 4.5), 4.3, .3), "lowpass", 130)); play(cracks, filter(gain(crush.loud, 3), "bandpass", 750, .5));
  play(noise, filter(beat(gain(shake.loud, 2), 15, .55), "bandpass", 1100, .5), 1); play(noise, filter(beat(gain(shake.loud, 3), 15, .5), "lowpass", 170), 2);
  play(noise, filter(gain(run.loud, 2.6), "bandpass", 480, .6), 3); play(noise, filter(gain(run.loud, .7), "highpass", 2400), 4);
  return (is) => {
    const now = ctx.currentTime; all.gain.cancelScheduledValues(now); if (!is) { all.gain.setTargetAtTime(0, now, .03); return; } all.gain.setTargetAtTime(1, now, .06); all.gain.setTargetAtTime(0, now + LEFT, .08);
    for (const [v, { loud, side }] of [[crush, is.crush], [shake, is.shake], [run, is.run]] as const) { v.loud.gain.setTargetAtTime(loud, now, FOLLOW); v.side.setTargetAtTime(side * .8, now, FOLLOW); }
  };
}

/** Whether the visitor wants it, as on the machines' own pages (viewer/src/drive-sound.ts), and there as here. */ const KEPT = "synergon.driveSound";
/** The plant's sound with its switch, which the key M works too: on at first, and then as it was left. */
export class PlantSound {
  private on = stored(KEPT) !== "off"; private near = false; private readonly sound = new Sound<Heard>(voices);
  readonly at = button("Sound", () => { this.on = !this.on; store(KEPT, this.on ? "on" : "off"); this.show(); });
  constructor(private readonly all: readonly Noise[]) { this.at.append(h("kbd", "dr-keys dr-easy", "M")); this.show(); globalThis.addEventListener?.("keydown", (x) => { const e = x as KeyboardEvent; if (e.code === "KeyM" && !document.querySelector("dialog[open]") && this.near && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target as Element).closest?.("input, select, textarea")) this.at.click(); }); }
  private show() { this.at.setAttribute("aria-pressed", String(this.on)); if (!this.on) this.sound.hear(); }
  /** Who hears it at this picture: where, and which way they look; nothing: nobody is near. */
  hear(eye?: P3, ahead: readonly [number, number] = [0, 1]) { this.near = !!eye; if (!this.on || !eye) { this.sound.hear(); return; } const is = heard(this.all, eye, ahead); this.sound.hear(is.crush.loud || is.shake.loud || is.run.loud ? is : undefined); }
}
