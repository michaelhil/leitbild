// A job on a component, as the component page shows it: the panel's steps or briefing, and what the picture shows of a step. The job
// and its meaning are shared/job.ts; component-app.ts owns the page. Nothing here knows a job or a component by name.
import type { CardPart, ComponentCard, Fact } from "../../shared/component-card.ts";
import { after, effort, moves, pieces, riders, type Job, type JobStep } from "../../shared/job.ts";
import type { At } from "./component-address.ts";
import { PLAIN, type Look, type Out, type Side } from "./component-view.ts";
import { quantity } from "./component-facts.ts"; import { number } from "../../packages/bar/words.ts";
import { button, h, linked } from "../../packages/bar/dom.ts";

/** `at`: which step, from 1; 0 is before the first. A briefing goes through the steps where somebody must stop or cannot go back. */
export interface Work { job: Job; at: number; briefing: boolean }
/** Milliseconds one part takes on its way in or out. */
export const MOVE_MS = 1500;
/** An opening is looked into from here. */
const ABOVE: Side = [.62, 1, .72];

export const briefed = (job: Job) => job.steps.flatMap((s, i) => s.critical || s.hold ? [i + 1] : []);
export const stepsOf = (w: Pick<Work, "job" | "briefing">) => [0, ...(w.briefing ? briefed(w.job) : w.job.steps.map((_, i) => i + 1))];
/** The job, the step and the way of telling it that an address names. */
export function workAt(card: ComponentCard | undefined, shown: At): Work | undefined {
  const job = card?.jobs?.find((j) => j.id === shown.job); if (!job) return undefined;
  const briefing = !!shown.briefing, at = job.steps.findIndex((s) => s.id === shown.step) + 1;
  // an address can name a step that the briefing leaves out: then the next one it has
  return { job, briefing, at: !at ? 0 : briefing ? briefed(job).find((n) => n >= at) ?? briefed(job).at(-1)! : at };
}
/** What a briefing asks of a step, each with the answer: covered until the crew has said it. */
const asks = (s: JobStep) => [...(s.hold ? ["hold"] : []), ...(s.critical ? ["critical"] : []), ...(s.wrong ? ["wrong"] : [])];
/** Something of the open step is still covered: then nothing may give the answer away, the picture included. */
export const covered = ({ job, at, briefing }: Work, seen: ReadonlySet<string>) => briefing && !!at && asks(job.steps[at - 1]!).some((k) => !seen.has(job.steps[at - 1]!.id + " " + k));

const nodes = (card: ComponentCard, ids: readonly string[] = []) => ids.flatMap((id) => card.parts.find((p) => p.id === id)?.node ?? []);
const outs = (parts: readonly CardPart[]): Record<string, number> => Object.fromEntries(parts.map((p) => [p.node!, 1]));
/** What a node is in and what it rides on (the `with` of its way), all the way up. */
const holders = (card: ComponentCard, node: string): string[] => {
  const p = card.parts.find((q) => q.node === node), up = [p?.parent ? card.parts.find((q) => q.id === p.parent)?.node : undefined, card.ways?.find((w) => w.node === node)?.with];
  return up.filter((n): n is string => !!n).flatMap((n) => [n, ...holders(card, n)]);
};
/** What the picture shows of a step when `t` of it is done, 0 to 1: its parts one after the other on their way, without what came off
 *  before, and the parts in front of the work as an outline. `about`: what the camera goes to, in each of `outs`, its places; `settled`:
 *  what it goes to when nothing moves any more, if that is somewhere else: the place of the work, an opening from high above. */
export function lookAt(card: ComponentCard, { job, at }: Work, t: number): { look: Look; about: string[]; outs: Out[]; poses?: Look["pose"][]; moving: number; from?: Side; settled?: { nodes: string[]; out: Out; from?: Side } } {
  const step = job.steps[at - 1]; if (!step) return { look: { ...PLAIN, out: {}, pose: { ...job.set }, hidden: nodes(card, job.without) }, about: [], outs: [{}], moving: 0 };
  const before = after(job, card, at - 1), end = after(job, card, at), all = moves(card, step), out = outs(before.out), turned = Object.entries(step.set ?? {}), pose = { ...before.pose };
  turned.forEach(([id, to], i) => { const from = pose[id] ?? to; pose[id] = from + (to - from) * Math.min(1, Math.max(0, t * turned.length - i)); });
  all.forEach(({ part, back }, i) => { const done = Math.min(1, Math.max(0, t * all.length - i)); out[part.node!] = back ? 1 - done : done; });
  // what rides on a part that moves is moved too: it is lit and framed with it
  const moved = all.map((m) => m.part.node!), rides = all.flatMap(({ part, back }) => riders(card, part, (back ? end : before).out).map((p) => p.node!)).filter((n) => !moved.includes(n)), shown = nodes(card, step.show), lit = [...new Set([...moved, ...rides, ...shown])], lids = (all: string[]) => all.filter((x) => !job.things![x]!.high), things = lids(t < 1 ? before.things.filter((x) => !step.off?.includes(x)) : end.things);
  // a tube is seen where it is brought or taken away: over its part, or round it where that hangs
  const tubes = [...step.on ?? [], ...step.off ?? []].flatMap((x) => { const { high, over } = job.things?.[x] ?? {}, node = nodes(card, [over ?? ""])[0]; return high && node && !moved.includes(node) && (step.on?.includes(x) || before.out.some((p) => p.node === node)) ? [{ node, high }] : []; }), round = tubes.map((x) => x.node);
  // an opening is looked at when this step leaves it; while its cover lies, the later steps are seen from above, with it
  const left = lids(end.things).some((x) => !before.things.includes(x)), lies = lids(end.things).length > 0;
  const place = lit.length ? [...new Set([...lit, ...nodes(card, job.through)])] : [], opening = lids(end.things).flatMap((x) => nodes(card, [job.things![x]!.over ?? ""]));
  // what came off before is not seen, nor what rides on it; but where the step works on something in it or on it, it is seen where it was put
  const held = new Set([...round, ...lit.flatMap((n) => holders(card, n))]), gone = before.out.map((p) => p.node!).filter((n) => !moved.includes(n)), aside = gone.filter((n) => held.has(n)), off = gone.filter((n) => !held.has(n));
  const faint = nodes(card, job.through).filter((n) => !lit.includes(n)), hidden = [...nodes(card, job.without), ...off, ...(card.ways ?? []).map((w) => w.node).filter((n) => !off.includes(n) && !lit.includes(n) && !held.has(n) && holders(card, n).some((x) => off.includes(x)))];
  // in a cut only what this step moves is out of its place; there it is whole, with what rides on it, and cut again where it belongs
  const away = moved.filter((n) => out[n]! > 0), uncut = step.cut ? [...nodes(card, step.whole), ...away, ...(away.length ? rides : [])] : [];
  return {
    look: { ...PLAIN, pose, out: step.cut ? Object.fromEntries(moved.map((n) => [n, out[n]!])) : out, lit, faint, hidden, ...(uncut.length ? { whole: uncut } : {}), covers: things.flatMap((x) => nodes(card, [job.things![x]!.over ?? ""])), water: things.flatMap((x) => job.things![x]!.is ? nodes(card, [job.things![x]!.over ?? ""]) : []),
      ...(tubes.length ? { tubes } : {}), ...(things.some((x) => job.things![x]!.wide) ? { wide: Object.fromEntries(things.flatMap((x) => { const { over, wide } = job.things![x]!; return wide ? nodes(card, [over ?? ""]).map((n) => [n, wide]) : []; })) } : {}) }, about: tubes.length ? [...new Set([...round, ...lit])] : all.length || step.cut || aside.length ? lit : !opening.length ? place : left || !lit.length ? opening : lit, ...(lies && !aside.length && !tubes.length ? { from: ABOVE } : {}), outs: all.length ? [outs(before.out), outs(end.out)] : aside.length && !step.cut ? [outs(before.out)] : [{}], ...(turned.length ? { poses: [before.pose, end.pose] } : {}), moving: all.length || turned.length,
    ...(tubes.length ? {} : opening.length && left && !aside.length ? { settled: { nodes: opening, out: {}, from: ABOVE } } : all.length && all.every((m) => m.back) ? { settled: { nodes: place, out: outs(end.out) } } : {}),
  };
}

/** The parts of a step, the first one first: what comes off, goes on or is shown. */
export const partsOf = (card: ComponentCard, { job, at }: Work): CardPart[] => { const s = job.steps[at - 1]; return [...s?.off ?? [], ...s?.on ?? [], ...s?.show ?? []].flatMap((id) => card.parts.find((p) => p.id === id) ?? []); };

const hours = ([lo, hi]: readonly [number, number]) => lo === hi ? `${number(lo)} h` : `${number(lo)} to ${number(hi)} h`;
export const summary = (job: Job) => { const e = effort(job); return `${job.steps.length} steps · ${job.begin ? "you drive" : hours(e.clock)}`; };

/** The panel under the page's heading: the steps, the open one told in full. `seen`: what a briefing has uncovered. `to`: the address of
 *  what is shown with something changed. */
export function jobPanel(card: ComponentCard, w: Work, to: (change: At) => string, row: (f: Fact) => HTMLElement, seen: Set<string>, redraw: () => void): Node[] {
  const { job, at, briefing } = w, link = (label: string, on: boolean, href: string) => { const a = h("a", null, label); a.href = href; if (on) a.setAttribute("aria-current", "true"); return a; }, way = (label: string, on: boolean, href: string) => { const a = link(label, on, href); a.dataset.key = label; return a; };
  const list = h("ol", "cp-job" + (briefing ? " cp-briefing" : ""), ...stepsOf(w).map((n) => {
    const step = job.steps[n - 1], a = link(step?.do ?? "Before the work starts", n === at, to({ step: step?.id })); a.className = "cp-jobstep" + (n ? "" : " cp-first"); if (n) a.prepend(h("span", "cp-num", String(n)));
    if (step?.critical) a.append(h("span", "cp-mark cp-danger", "Critical")); if (step?.hold) a.append(h("span", "cp-mark", "Stop"));
    const li = h("li", null, a); if (n === at) { li.className = "cp-open"; li.append(step ? told(card, job, step, briefing, to, row, seen, redraw) : start(job, briefing)); } return li;
  }));
  return [briefed(job).length ? h("div", "cp-ways cp-jobways", way("All steps", !briefing, to({ briefing: undefined })), way("Briefing", briefing, to({ briefing: "yes", ...(briefed(job).includes(at) ? {} : { step: undefined }) }))) : h("span"), list];
}
function start(job: Job, briefing: boolean): HTMLElement {
  const e = effort(job);
  return h("div", "cp-told", h("p", null, briefing ? "For the crew, together, before anyone starts. Each step here has a point where somebody must stop, or cannot go back. Say the answer first, then uncover it." : job.about),
    h("h3", null, "What must be true first"), h("ul", null, ...job.start.map((x) => h("li", null, x))),
    h("h3", null, "How much work"), h("p", null, `${hours(e.clock)} on the clock, ${hours(e.people)} of people's time.`), h("p", "cp-fine", ...linked(job.basis)));
}
function told(card: ComponentCard, job: Job, step: JobStep, briefing: boolean, to: (change: At) => string, row: (f: Fact) => HTMLElement, seen: Set<string>, redraw: () => void): HTMLElement {
  /** In a briefing the answer stays covered until the crew has said it. */
  const box = (kind: string, title: string, ask: string, text: string) => {
    const key = step.id + " " + kind; if (!briefing || seen.has(key)) { const s = h("section", "cp-box cp-" + kind, h("h3", null, title), h("p", null, text)); if (briefing) { s.dataset.key = key; s.tabIndex = -1; } return s; }
    const b = button("", () => { seen.add(key); redraw(); }, "cp-box cp-ask"); b.dataset.key = key; b.append(h("span", null, ask), h("strong", null, "Uncover")); return b;
  };
  const moved = [...new Set(moves(card, step).map((m) => m.part))], ids = [...step.off ?? [], ...step.on ?? []], gear = step.lift ? job.gear?.[step.lift] : undefined;
  // a part's weight, and what is on the hook with it: itself and what rides with it, each as stated, added up
  const own = (q: CardPart) => q.facts.find((x) => x.name === "mass"), kg = (f: Fact | undefined) => f && typeof f.value === "number" ? [f.value, f.range ?? 0].map((x) => x * (f.unit === "t" ? 1000 : 1)) : undefined;
  const heavy = ids.flatMap((id) => {
    const p = card.parts.find((q) => q.id === id), f = p && (own(p) ?? card.parts.find((q) => q.id === p.parent)?.facts.find((x) => x.name === "mass")); if (!p || !f || !moved.some((m) => pieces(card, p).includes(m))) return [];
    const alone = `${p.label}: ${quantity(f)}${f.range ? `, give or take ${number(f.range)}` : ""}`, on = riders(card, p, after(job, card, job.steps.indexOf(step)).out), all = [f, ...on.map(own)].map(kg);
    if (!on.length || all.some((x) => !x)) return [alone];
    const [sum, range] = all.reduce<[number, number]>((a, x) => [a[0] + x![0]!, a[1] + x![1]!], [0, 0]);
    return [`${p.label} with ${on.map((q) => q.label.toLowerCase()).join(", ")}: ${quantity({ value: sum, unit: "kg" })}, give or take ${number(range)}`, alone];
  });
  const line = (name: string, ...text: string[]) => text.length ? [h("dt", null, name), h("dd", null, ...text.map((x) => h("div", null, x)))] : [];
  return h("div", "cp-told",
    ...(step.hold ? [box("hold", `Stop. Wait for the go from ${step.hold.by}`, "Who has to say go, and what do they check?", step.hold.ask)] : []),
    h("p", "cp-do", step.say),
    ...(step.critical ? [box("critical", "Critical", "What makes this step critical?", step.critical)] : []),
    ...(step.wrong ? [box("wrong", "What can go wrong", "What can go wrong, and what follows?", step.wrong)] : []),
    // a briefing is about the points to stop at; weights and crew are the plan's, and would give answers away
    ...(briefing ? [] : [h("dl", "cp-list2", ...line("Weight", ...heavy), ...line("Lifted with", ...(gear ? [`${gear.label}, up to ${quantity({ value: gear.carries, unit: "kg" })}`] : [])), ...line("Who", ...(step.who ? [step.who.join(", ")] : [])), ...line("Time", ...(step.hours ? [hours(step.hours)] : [])),
      ...(card.work ?? []).filter((w) => moved.some((m) => m.node === w.node)).flatMap((w) => { const a = h("a", "cp-link", w.label); a.href = to({ reach: w.id }); return [h("dt", null, "See and reach"), h("dd", null, a)]; })),
    ...(step.needs || step.facts ? [h("div", "cp-facts", ...[...step.needs ?? [], ...step.facts ?? []].flatMap((n) => card.facts.filter((f) => f.name === n)).map(row))] : [])]));
}
