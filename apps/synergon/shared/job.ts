// A job on a component, step by step: what comes off and goes back on, who says go, what cannot be undone. The steps are written in
// jobs/<component>/<job>.toml (generator/jobs.ts reads them) and name parts of the component only. What must be off first, what must be
// so before a part is lifted or goes back, and what it weighs are the component's facts: `faults` holds the job against them.
import { comesOut, type CardPart, type ComponentCard } from "./component-card.ts";
import type { Read, Settings } from "./simulation.ts";

/** Comes before its step: nobody goes on until `by` has answered. `then`: what is so from there on. */
export interface Hold { ask: string; by: string; then: string[] }
/** What has to be so in the run a job is driven in, all of it for so many seconds on end: a reading at least and at most so much, in its own unit; a setting
 *  at one of its options; `view`: where the driver looks from, one of the model's views (shared/manifest.ts viewsOf). */
export interface When { for: number; is: Readonly<Record<string, { least?: number; most?: number } | string>> }
/** A fact a driven job may name: the component's, or what its run adds to them. */
export const factOf = (card: ComponentCard, name?: string) => [...card.facts, ...card.simulation?.own ?? []].find((f) => f.name === name);
/** Whether all of it is so now. */
export const so = (w: When, is: Read, set: Settings) => Object.entries(w.is).every(([k, x]) => { if (typeof x === "string") return set[k] === x; const v = [is[k]!].flat() as number[]; return v[0]! >= (x.least ?? -Infinity) && v.at(-1)! <= (x.most ?? Infinity); });
export interface JobStep {
  id: string; do: string; say: string;
  /** Parts, or things of the job, that come off and go on; parts to look at. `lift`: with which of the job's gear. */
  off?: string[]; on?: string[]; show?: string[]; lift?: string;
  /** What it shows is inside: the model is cut open. `whole`: parts the cut goes round, as a drawing leaves a lever whole. */
  cut?: boolean; whole?: string[];
  /** Where joints of the model go in this step, one after the other, in metres and radians. A step moves joints or parts, not both. */
  set?: Record<string, number>;
  /** Lists of sentences among the component's facts, by name: all of it has to be so before this step, and to have come true in that order. */
  needs?: string[];
  hold?: Hold; critical?: string; wrong?: string;
  /** In a job that is driven: when the step is done, and when what is `wrong` is being done. Its `show` names levers and switches, not parts. A name in
   *  braces in a text stands for that limit of its step, or for that fact of the component. */
  until?: When; "wrong-when"?: When;
  /** What is so after the step, and what no longer is: the sentences the component's facts use. */
  then?: string[]; ends?: string[];
  /** Facts of the component that a person needs here, by name. */
  facts?: string[]; who?: string[]; hours?: [number, number];
}
export interface Job {
  id: string; label: string; about: string;
  /** Where the order, the crew and the hours come from; and the line that always stands under the steps. */
  basis: string; note: string;
  /** What must be so before the first step. */
  start: string[];
  /** Where each joint that a step moves stands before the first one. */
  set?: Record<string, number>;
  /** Where the work leaves a joint it is meant to move (a valve opened); every other joint ends where it stood. */
  leaves?: Record<string, number>;
  /** Parts that stand before the work, drawn as an outline while something moves. */
  through?: string[];
  /** Parts that are not there while the work is done, such as the water of a vessel that is drained: no step draws them. */
  without?: string[];
  /** What is brought along and taken away again; `over`: it lies where this part was; `is`: drawn as water, blue and see-through, and not as a lid.
   *  `high`: no lid but a tube this high, drawn see-through in the step that brings it or takes it away: over the part while
   *  that is in its place, round it when it is out.
   *  `wide`: a round lid this wide in the middle of where the part was, for an opening that is narrower than its part: what lies round the opening, a seal, stays seen. */
  things?: Record<string, { label: string; over?: string; is?: "water"; high?: number; wide?: number }>;
  /** What heavy parts are lifted with, and how much it carries, in kilograms. */
  gear?: Record<string, { label: string; carries: number }>;
  /** It is driven: where in the component's run it begins; and the readings that tell at its end how well it went, with what they should be. */
  begin?: string; score?: When["is"]; /** From where one looks first, one of the model's views; the first of them, if it does not say. */ view?: string;
  /** It also has a page for whoever knows the work, to read before it: with these facts of the component, or of its run. */
  brief?: string[];
  steps: JobStep[];
}
/** The most one person lifts by hand, in kilograms (ISO 11228-1, reference mass). */
const BY_HAND = 25;

const list = (p: CardPart | undefined, name: string): string[] => { const v = p?.facts.find((f) => f.name === name)?.value; return Array.isArray(v) ? v as string[] : []; };
const hasWay = (card: ComponentCard, p: CardPart) => !!card.ways?.some((w) => w.node === p.node);
/** The parts with a way out that a part is taken apart into: itself, or those under it. In the order they come out. */
export function pieces(card: ComponentCard, p: CardPart): CardPart[] {
  if (hasWay(card, p)) return [p];
  return card.parts.filter((q) => q.parent === p.id).flatMap((q) => pieces(card, q)).sort((a, b) => comesOut(card, a)!.first - comesOut(card, b)!.first);
}
/** A part and what it belongs to, as far up as that does not come out in one: what is asked of a whole is asked of each of its pieces. */
function wholes(card: ComponentCard, p: CardPart): CardPart[] { const up = card.parts.find((q) => q.id === p.parent); return up && !hasWay(card, up) ? [p, ...wholes(card, up)] : [p]; }
/** What rides with a part on its way (the `with` of their ways, and what rides with those) and is not out yet: it is lifted with the part. */
export function riders(card: ComponentCard, p: CardPart, out: readonly CardPart[] = []): CardPart[] {
  return card.parts.filter((q) => q.node && !out.includes(q) && card.ways?.some((w) => w.node === q.node && w.with === p.node)).flatMap((q) => [q, ...riders(card, q, out)]);
}
/** The most a part can weigh, in kilograms: as stated, or all it is made of, or at worst all of what it belongs to. */
function most(card: ComponentCard, p: CardPart): number | undefined {
  const own = (q: CardPart) => { const f = q.facts.find((x) => x.name === "mass"); return typeof f?.value === "number" ? (f.value + (f.range ?? 0)) * (f.unit === "t" ? 1000 : 1) : undefined; };
  const all = pieces(card, p).filter((q) => q !== p).map(own); return own(p) ?? (all.length && all.every((x) => x !== undefined) ? all.reduce((a, b) => a + b, 0) : wholes(card, p).map(own).find((x) => x !== undefined));
}

/** What moves in a step, one after the other: out in the order the model comes apart, back the other way round. */
export function moves(card: ComponentCard, step: JobStep): { part: CardPart; back: boolean }[] {
  const of = (ids: string[] = []) => ids.flatMap((id) => { const p = card.parts.find((q) => q.id === id); return p ? pieces(card, p) : []; }).sort((a, b) => comesOut(card, a)!.first - comesOut(card, b)!.first);
  return [...of(step.off).map((part) => ({ part, back: false })), ...of(step.on).reverse().map((part) => ({ part, back: true }))];
}

/** Where the work stands after `n` steps: the parts that are out, the things in place, where the joints stand, what is so. */
export interface State { out: CardPart[]; things: string[]; pose: Record<string, number>; so: string[] }
export function after(job: Job, card: ComponentCard, n: number): State {
  const s: State = { out: [], things: [], pose: { ...job.set }, so: [...job.start] };
  for (const step of job.steps.slice(0, n)) {
    for (const m of moves(card, step)) s.out = m.back ? s.out.filter((p) => p !== m.part) : [...s.out, m.part];
    s.things = [...s.things.filter((t) => !step.off?.includes(t)), ...(step.on ?? []).filter((t) => job.things?.[t])];
    Object.assign(s.pose, step.set); s.so = [...s.so, ...step.hold?.then ?? [], ...step.then ?? []].filter((x) => !step.ends?.includes(x));
  }
  return s;
}

/** Everything in a job that its component does not allow, each in a sentence that names the step. Empty: none was found, which is not
 *  the same as a job that is right; a person who knows the work has to read it. */
export function faults(job: Job, card: ComponentCard): string[] {
  if (job.begin) return [];      // nothing comes off; it is held against its run instead, when the cards are built (generator/jobs.ts, drivenJob)
  const out: string[] = [], ids = new Set<string>(), part = (id: string) => card.parts.find((p) => p.id === id), off = new Set<CardPart>(), things = new Set<string>(), open = new Set<CardPart>();
  const known = new Set(card.facts.map((f) => f.name)), asked = new Set([...card.parts.flatMap((p) => [...list(p, "before-lifting"), ...list(p, "before-refitting")]), ...["before-running", "over-before-running", ...job.steps.flatMap((s) => s.needs ?? [])].flatMap((n) => list({ facts: card.facts } as CardPart, n))]);
  const named = (p: CardPart) => p.label.toLowerCase(), beside = (p: CardPart, name: string) => card.parts.find((q) => q.parent === p.parent && q.id.split("/").at(-1) === name);
  /** The parts that must be off before a piece comes out. */
  const first = (p: CardPart) => wholes(card, p).flatMap((w) => list(w, "off-first").map((n) => beside(w, n)).filter((q) => q !== undefined));
  // every list of sentences stands in the order in which they have to come true (the library's guide)
  const whole = { facts: card.facts } as CardPart, running = list(whole, "before-running"), over = list(whole, "over-before-running"), since = new Map(job.start.map((x) => [x, -1]));
  // what ended and is said again counts from then
  const lasting = new Set(job.start); job.steps.forEach((s, i) => { for (const x of [...s.hold?.then ?? [], ...s.then ?? []]) if (!lasting.has(x)) { lasting.add(x); since.set(x, i); } for (const x of s.ends ?? []) lasting.delete(x); });
  const orders = new Set([running, ...card.parts.flatMap((p) => [list(p, "before-lifting"), list(p, "before-refitting")])].flatMap((l) => l.slice(1).map((x, k) => JSON.stringify([l[k], x]))));
  for (const pair of orders) { const [a, b] = JSON.parse(pair) as [string, string], [i, j] = [since.get(a), since.get(b)]; if (i !== undefined && j !== undefined && j < i) out.push(`${j < 0 ? "start" : job.steps[j]!.id}: "${b}" is said before "${a}", which has to come first`); }
  // what is asked of a part that goes back, or of the whole, cannot be known while parts are still coming off
  const lastOff = job.steps.findLastIndex((s) => moves(card, s).some((m) => !m.back)), pose: Record<string, number> = { ...job.set }, later = new Set([...card.parts.flatMap((p) => list(p, "before-refitting")), ...running]);
  for (const x of later) { const i = since.get(x); if (i !== undefined && lastOff >= 0 && i <= lastOff) out.push(`${i < 0 ? "start" : job.steps[i]!.id}: "${x}" is said before the last part has come off, when nobody can know it yet`); }
  if (!job.start.length) out.push("start: it does not say what must be so before the first step");
  for (const id of job.through ?? []) if (!part(id)) out.push(`through: there is no part "${id}"`);
  for (const id of job.without ?? []) if (!part(id)) out.push(`without: there is no part "${id}"`); else if (job.steps.some((s) => [...s.off ?? [], ...s.on ?? [], ...s.show ?? []].includes(id))) out.push(`without: a step works on "${id}", which is not drawn`);
  for (const [id, t] of Object.entries(job.things ?? {})) if (t.over && !part(t.over)) out.push(`${id}: there is no part "${t.over}"`);
  /** What is so, and since which step, without a break. */
  const so = new Map(job.start.map((x) => [x, -1]));
  job.steps.forEach((step, i) => {
    const say = (text: string) => out.push(`${step.id}: ${text}`);
    if (ids.has(step.id)) say("two steps have this id"); ids.add(step.id);
    for (const n of step.facts ?? []) if (!known.has(n)) say(`the component has no fact "${n}"`);
    for (const id of step.show ?? []) { const p = part(id); if (!p) say(`there is no part "${id}"`); else if (hasWay(card, p) && off.has(p)) say(`it shows the ${named(p)}, which is off`); }
    for (const id of step.whole ?? []) if (!part(id)) say(`there is no part "${id}"`); if (step.whole && !step.cut) say("it keeps parts whole in a cut, and is not cut open");
    if (step.set && (step.off || step.on)) say("it moves joints and parts; make two steps of it");
    for (const [id, to] of Object.entries(step.set ?? {})) { if (pose[id] === undefined) say(`it moves ${id}, and the job does not say where that stands before the first step`); else if (pose[id] === to) say(`${id} stands there already`); pose[id] = to; }
    const now = (x: string) => { if (!so.has(x)) so.set(x, i); };
    for (const x of step.hold?.then ?? []) { if (!asked.has(x)) say(`"${x}" is asked for by no part, so this hold could be dropped and nobody would notice`); now(x); }
    if (step.needs && !step.critical) say("it may only be done when a whole list is so, and the step does not call it critical");
    for (const n of step.needs ?? []) {
      const all = list(whole, n); if (!all.length) say(`the component has no list of sentences "${n}"`);
      for (const x of all) if (!so.has(x)) say(`it needs "${x}" (${n}), and no step or hold before this says so`);
      all.slice(1).forEach((x, k) => { const a = so.get(all[k]!), b = so.get(x); if (a !== undefined && b !== undefined && b < a) say(`"${x}" was said before "${all[k]}", which has to come first (${n})`); });
    }
    const gear = step.lift === undefined ? undefined : job.gear?.[step.lift]; if (step.lift !== undefined && !gear) say(`"${step.lift}" is none of the job's lifting gear`);
    const crew = (step.who ?? []).reduce((a, w) => a + (parseInt(w) || 1), 0);
    if (step.critical && !step.hold) say("this step is critical, and nobody is asked before it");
    if (step.critical && crew < 2) say("this step is critical, and it does not name at least two people");
    if (gear && crew < 2) say("something is lifted with gear, and the step does not name at least two people");
    /** What is named together is lifted together. */
    const lifted = (p: CardPart) => {
      const on = riders(card, p, after(job, card, i).out), all = [p, ...on].map((q) => most(card, q)), at = all.findIndex((x) => x === undefined);
      if (at >= 0) return say(`nobody states the weight of: ${named([p, ...on][at]!)}`);
      const kg = all.reduce((a, b) => a! + b!, 0)!;
      if (kg > BY_HAND && !gear) say(`the ${named(p)} can weigh ${Math.round(kg)} kg, and the step does not say what lifts it`);
      else if (gear && kg > gear.carries) say(`the ${named(p)} can weigh ${Math.round(kg)} kg, more than the ${gear.carries} kg that "${gear.label}" carries`);
    };
    const under = (id: string) => { const t = job.things![id]!.over; return t && part(t) && !job.things![id]!.high ? pieces(card, part(t)!) : []; }, thing = (ids: string[] = []) => ids.filter((id) => job.things?.[id]);
    for (const id of [...step.off ?? [], ...step.on ?? []]) if (!job.things?.[id]) { const p = part(id); if (!p) say(`there is no part "${id}"`); else if (!pieces(card, p).length) say(`the model has no way out for: ${named(p)}`); else lifted(p); }
    for (const id of thing(step.off)) { if (!things.delete(id)) say(`"${id}" is not there to take away`); for (const p of under(id)) if (off.has(p)) { open.add(p); if (!step.critical) say(`without "${job.things![id]!.label}" there is an opening, and the step does not call it critical`); } }
    const going = moves(card, step).flatMap((m) => m.back ? [] : [m.part]), answers = step.hold?.then ?? [];
    for (const q of going) for (const f of first(q)) if (pieces(card, f).some((x) => going.includes(x))) for (const x of list(q, "before-lifting")) if (answers.includes(x)) say(`"${x}" is asked before this step, when the ${named(f)} is still on`);
    for (const { part: q, back } of moves(card, step)) {
      if (!back) {
        if (off.has(q)) { say(`off already: ${named(q)}`); continue; }
        for (const f of first(q)) if (pieces(card, f).some((x) => !off.has(x))) say(`the ${named(q)} cannot come off with the ${named(f)} still on`);
        for (const w of wholes(card, q)) for (const x of list(w, "before-lifting")) if (!so.has(x)) say(`before the ${named(w)} is lifted: "${x}", and no step or hold before this says so`);
        if (!step.critical && q.facts.some((f) => f.name === "holds-pressure" && f.value === true)) say(`the ${named(q)} held back pressure, and the step does not call it critical`);
        if (q.facts.some((f) => f.name === "leaves-open" && f.value === true)) { open.add(q); if (!step.critical) say(`taking out the ${named(q)} leaves an opening, and the step does not call it critical`); }
        off.add(q);
      } else {
        if (!off.delete(q)) { say(`on already: ${named(q)}`); continue; }
        open.delete(q);
        for (const r of off) if (first(r).some((f) => pieces(card, f).includes(q))) say(`the ${named(q)} goes back before the ${named(r)}, which then cannot`);
        for (const id of things) if (under(id).includes(q)) say(`the ${named(q)} goes back, and "${job.things![id]!.label}" is still there`);
        for (const w of wholes(card, q)) for (const x of list(w, "before-refitting")) if (!so.has(x)) say(`before the ${named(w)} goes back: "${x}", and no step or hold before this says so`);
      }
    }
    for (const id of thing(step.on)) { if (things.has(id)) say(`"${id}" is there already`); things.add(id); for (const p of under(id)) { if (!off.has(p)) say(`"${job.things![id]!.label}" cannot lie where the ${named(p)} still is`); open.delete(p); } }
    // what keeps it from running is put on and taken off only where somebody is asked: the last that ends before it runs, a lock as a rule
    for (const x of [...step.then ?? [], ...step.ends ?? []]) if (x === over.at(-1) && !step.hold) say(`"${x}" begins or ends here, and nobody is asked before it`);
    for (const x of step.then ?? []) now(x);
    for (const x of step.ends ?? []) {
      if (!so.delete(x)) say(`"${x}" is not so, and cannot end`);
      for (const p of off) if (wholes(card, p).some((w) => list(w, "before-lifting").includes(x))) say(`"${x}" ends while a part is out that needs it: ${named(p)}`);
      const k = over.indexOf(x); if (k < 0 && asked.has(x)) continue;   // it has to be said again before something needs it
      if (k < 0) { say(`"${x}" ends, and the component does not say that it has to`); continue; }
      for (const y of over.slice(0, k)) if (so.has(y)) say(`"${x}" ends before "${y}", which has to end first`);
      if (k === over.length - 1) for (const y of running) if (!so.has(y)) say(`"${x}" ends, and nobody has said yet: "${y}"`);
    }
    for (const p of open) say(`the opening under the ${named(p)} is left uncovered`); open.clear();
  });
  if (off.size) out.push(`at the end: still off: ${[...off].map(named).join(", ")}`);
  for (const t of things) out.push(`at the end: "${job.things![t]!.label}" is still there`);
  for (const x of running) if (!so.has(x)) out.push(`at the end: "${x}", which it needs to run, and nobody has said so`);
  for (const x of over) if (so.has(x)) out.push(`at the end: "${x}" is still so`);
  for (const id of Object.keys(job.leaves ?? {})) if (job.set?.[id] === undefined) out.push(`at the end: ${id} is left somewhere, and the job does not say where it stood before`);
  for (const [id, was] of Object.entries({ ...job.set, ...job.leaves })) if (pose[id] !== was) out.push(job.leaves?.[id] === undefined ? `at the end: ${id} does not stand where it stood before the work` : `at the end: ${id} is not where the work is meant to leave it`);
  return [...new Set(out)];
}

/** Hours on the clock and hours of people, least and most. */
export function effort(job: Job): { clock: [number, number]; people: [number, number] } {
  const clock: [number, number] = [0, 0], people: [number, number] = [0, 0];
  for (const { hours, who } of job.steps) if (hours) { const n = (who ?? []).reduce((a, w) => a + (parseInt(w) || 1), 0); for (const k of [0, 1] as const) { clock[k] += hours[k]; people[k] += hours[k] * n; } }
  return { clock, people };
}
