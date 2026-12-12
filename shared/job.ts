// A job on a component, step by step: what comes off and goes back on, who says go, what cannot be undone. The steps are written in
// jobs/<component>/<job>.toml (generator/jobs.ts reads them) and name parts of the component only. What must be off first, what must be
// so before a part is lifted or goes back, and what it weighs are the component's facts: `faults` holds the job against them.
import { comesOut, type CardPart, type ComponentCard } from "./component-card.ts";

/** Comes before its step: nobody goes on until `by` has answered. `then`: what is so from there on. */
export interface Hold { ask: string; by: string; then: string[] }
export interface JobStep {
  id: string; do: string; say: string;
  /** Parts, or things of the job, that come off and go on; parts to look at. `lift`: with which of the job's gear. */
  off?: string[]; on?: string[]; show?: string[]; lift?: string;
  hold?: Hold; critical?: string; wrong?: string;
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
  /** Parts that stand before the work, drawn as an outline while something moves. */
  through?: string[];
  /** What is brought along and taken away again; `over`: it lies where this part was. */
  things?: Record<string, { label: string; over?: string }>;
  /** What heavy parts are lifted with, and how much it carries, in kilograms. */
  gear?: Record<string, { label: string; carries: number }>;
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
const kilograms = (card: ComponentCard, p: CardPart) => { for (const q of wholes(card, p)) { const f = q.facts.find((x) => x.name === "mass"); if (typeof f?.value === "number") return { most: (f.value + (f.range ?? 0)) * (f.unit === "t" ? 1000 : 1) }; } return undefined; };

/** What moves in a step, one after the other: out in the order the model comes apart, back the other way round. */
export function moves(card: ComponentCard, step: JobStep): { part: CardPart; back: boolean }[] {
  const of = (ids: string[] = []) => ids.flatMap((id) => { const p = card.parts.find((q) => q.id === id); return p ? pieces(card, p) : []; }).sort((a, b) => comesOut(card, a)!.first - comesOut(card, b)!.first);
  return [...of(step.off).map((part) => ({ part, back: false })), ...of(step.on).reverse().map((part) => ({ part, back: true }))];
}

/** Where the work stands after `n` steps: the parts that are out, the things in place, what is so. */
export interface State { out: CardPart[]; things: string[]; so: string[] }
export function after(job: Job, card: ComponentCard, n: number): State {
  const s: State = { out: [], things: [], so: [...job.start] };
  for (const step of job.steps.slice(0, n)) {
    for (const m of moves(card, step)) s.out = m.back ? s.out.filter((p) => p !== m.part) : [...s.out, m.part];
    s.things = [...s.things.filter((t) => !step.off?.includes(t)), ...(step.on ?? []).filter((t) => job.things?.[t])];
    s.so = [...s.so, ...step.hold?.then ?? [], ...step.then ?? []].filter((x) => !step.ends?.includes(x));
  }
  return s;
}

/** Everything in a job that its component does not allow, each in a sentence that names the step. Empty: none was found, which is not
 *  the same as a job that is right; a person who knows the work has to read it. */
export function faults(job: Job, card: ComponentCard): string[] {
  const out: string[] = [], ids = new Set<string>(), part = (id: string) => card.parts.find((p) => p.id === id), off = new Set<CardPart>(), things = new Set<string>(), so = new Set(job.start), open = new Map<CardPart, number>();
  const known = new Set(card.facts.map((f) => f.name)), asked = new Set([...card.parts.flatMap((p) => [...list(p, "before-lifting"), ...list(p, "before-refitting")]), ...["before-running", "over-before-running"].flatMap((n) => list({ facts: card.facts } as CardPart, n))]);
  const named = (p: CardPart) => p.label.toLowerCase(), beside = (p: CardPart, name: string) => card.parts.find((q) => q.parent === p.parent && q.id.split("/").at(-1) === name);
  /** The parts that must be off before a piece comes out. */
  const first = (p: CardPart) => wholes(card, p).flatMap((w) => list(w, "off-first").map((n) => beside(w, n)).filter((q) => q !== undefined));
  if (!job.start.length) out.push("start: it does not say what must be so before the first step");
  for (const id of job.through ?? []) if (!part(id)) out.push(`through: there is no part "${id}"`);
  for (const [id, t] of Object.entries(job.things ?? {})) if (t.over && !part(t.over)) out.push(`${id}: there is no part "${t.over}"`);
  job.steps.forEach((step, i) => {
    const say = (text: string) => out.push(`${step.id}: ${text}`);
    if (ids.has(step.id)) say("two steps have this id"); ids.add(step.id);
    for (const n of step.facts ?? []) if (!known.has(n)) say(`the component has no fact "${n}"`);
    for (const id of step.show ?? []) if (!part(id)) say(`there is no part "${id}"`);
    for (const x of step.hold?.then ?? []) { if (!asked.has(x)) say(`"${x}" is asked for by no part, so this hold could be dropped and nobody would notice`); so.add(x); }
    const gear = step.lift === undefined ? undefined : job.gear?.[step.lift]; if (step.lift !== undefined && !gear) say(`"${step.lift}" is none of the job's lifting gear`);
    const lifted = (p: CardPart) => {
      const kg = kilograms(card, p); if (!kg) return say(`nobody states what the ${named(p)} weighs`);
      if (kg.most > BY_HAND && !gear) say(`the ${named(p)} can weigh ${Math.round(kg.most)} kg, and the step does not say what lifts it`);
      else if (gear && kg.most > gear.carries) say(`the ${named(p)} can weigh ${Math.round(kg.most)} kg, more than the ${gear.carries} kg that "${gear.label}" carries`);
    };
    const under = (id: string) => { const t = job.things![id]!.over; return t && part(t) ? pieces(card, part(t)!) : []; }, thing = (ids: string[] = []) => ids.filter((id) => job.things?.[id]);
    for (const id of [...step.off ?? [], ...step.on ?? []]) if (!job.things?.[id]) { const p = part(id); if (!p) say(`there is no part "${id}"`); else if (!pieces(card, p).length) say(`the ${named(p)} has no way out`); }
    for (const id of thing(step.off)) { if (!things.delete(id)) say(`"${id}" is not there to take away`); for (const p of under(id)) if (off.has(p)) open.set(p, i); }
    for (const { part: q, back } of moves(card, step)) {
      lifted(q);
      if (!back) {
        if (off.has(q)) { say(`the ${named(q)} is off already`); continue; }
        for (const f of first(q)) if (pieces(card, f).some((x) => !off.has(x))) say(`the ${named(q)} cannot come off while the ${named(f)} is on`);
        for (const w of wholes(card, q)) for (const x of list(w, "before-lifting")) if (!so.has(x)) say(`before the ${named(w)} is lifted: "${x}", which nothing has made so`);
        if (q.facts.some((f) => f.name === "leaves-open" && f.value === true)) { open.set(q, i); if (!step.critical) say(`taking out the ${named(q)} leaves an opening, and the step does not call it critical`); }
        off.add(q);
      } else {
        if (!off.delete(q)) { say(`the ${named(q)} is on already`); continue; }
        open.delete(q);
        for (const r of off) if (first(r).some((f) => pieces(card, f).includes(q))) say(`the ${named(q)} goes back before the ${named(r)}, which then cannot`);
        for (const id of things) if (under(id).includes(q)) say(`the ${named(q)} goes back, and "${job.things![id]!.label}" is still there`);
        for (const w of wholes(card, q)) for (const x of list(w, "before-refitting")) if (!so.has(x)) say(`before the ${named(w)} goes back: "${x}", which nothing has made so`);
      }
    }
    for (const id of thing(step.on)) { if (things.has(id)) say(`"${id}" is there already`); things.add(id); for (const p of under(id)) { if (!off.has(p)) say(`"${job.things![id]!.label}" cannot lie where the ${named(p)} still is`); open.delete(p); } }
    for (const x of step.then ?? []) so.add(x);
    for (const x of step.ends ?? []) {
      if (!so.delete(x)) say(`"${x}" is not so, and cannot end`);
      for (const p of off) if (wholes(card, p).some((w) => list(w, "before-lifting").includes(x))) say(`"${x}" ends while the ${named(p)} is out, which needs it`);
    }
    for (const [p, at] of open) if (at < i) { say(`the opening under the ${named(p)} is left uncovered`); open.delete(p); }
  });
  if (off.size) out.push(`at the end: still off: ${[...off].map(named).join(", ")}`);
  for (const t of things) out.push(`at the end: "${job.things![t]!.label}" is still there`);
  const whole = { facts: card.facts } as CardPart;
  for (const x of list(whole, "before-running")) if (!so.has(x)) out.push(`at the end: "${x}", which it needs to run, and nothing has made so`);
  for (const x of list(whole, "over-before-running")) if (so.has(x)) out.push(`at the end: "${x}" is still so`);
  return out;
}

/** Hours on the clock and hours of people, least and most. */
export function effort(job: Job): { clock: [number, number]; people: [number, number] } {
  const clock: [number, number] = [0, 0], people: [number, number] = [0, 0];
  for (const { hours, who } of job.steps) if (hours) { const n = (who ?? []).reduce((a, w) => a + (parseInt(w) || 1), 0); for (const k of [0, 1] as const) { clock[k] += hours[k]; people[k] += hours[k] * n; } }
  return { clock, people };
}
