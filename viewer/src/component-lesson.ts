// A job that is driven: the line over the picture tells its present step, the run itself says when that is done and when a mistake is being made, and at
// the end the run's own numbers say how it went. What a step asks for is shared/job.ts; nothing here knows a job or a machine by name.
import type { ComponentCard } from "../../shared/component-card.ts";
import { so, type Job, type When } from "../../shared/job.ts";
import { STANDS, type Read, type Run, type Simulation } from "../../shared/simulation.ts";
import { quantity } from "./component-facts.ts";
import { told } from "./component-run.ts";
import { h } from "./dom.ts";

export class Lesson {
  /** How many steps are done. */ at = 0;
  private since?: number; private slip?: number; private end?: Read; private wrong?: { t: number; text: string };
  /** `leave`, `next`: the addresses of the list it was chosen from and of the lesson after it. */
  constructor(readonly job: Job, private readonly card: ComponentCard, private readonly sim: Simulation, readonly leave: string, readonly next?: string) {}
  get step() { return this.job.steps[this.at]; }
  begin() { this.at = 0; this.since = this.slip = this.end = this.wrong = undefined; }
  /** On with the run, which is looked at from `view`. */
  go(run: Run, view: string) {
    const step = this.step; if (!step) return; const t = run.time, is = run.read(), set = { ...run.settings, view }, since = (w: When | undefined, was?: number) => w && so(w, is, set) ? was ?? t : undefined, long = (w: When | undefined, from?: number) => from !== undefined && t - from >= w!.for;
    this.slip = since(step["wrong-when"], this.slip); if (long(step["wrong-when"], this.slip)) this.wrong = { t, text: this.fill(step.wrong!, step["wrong-when"]) };
    this.since = since(step.until, this.since); if (long(step.until, this.since)) { this.at++; this.since = this.slip = undefined; if (!this.step) this.end = is; }
  }
  /** Whether the step uses this lever or switch, or this position of it. */
  uses(name: string, option?: string) { const x = this.step?.until!.is[name]; return typeof x === "string" ? !option || x === option : !!x || !!this.step?.show?.includes(name); }
  /** "at least 5 km/h" */
  private limit(name: string, { least, most }: { least?: number; most?: number }) { const r = this.sim.readings.find((x) => x.id === name)!; return least === undefined ? `at most ${told(r, most!)}` : most === undefined ? `at least ${told(r, least)}` : told(r, [least, most]); }
  fill(text: string, w?: When) { return text.replace(/\{([^}]*)\}/g, (_, name: string) => { const x = w?.is[name]; return typeof x === "object" ? this.limit(name, x) : quantity(this.card.facts.find((f) => f.name === name)!)!; }); }
  /** The mistake that is being made: as long as it is, and a moment more. */
  mistake(now: number) { return this.step && this.wrong && now - this.wrong.t < STANDS ? this.wrong.text : ""; }
  /** The line: what to do now, or what came out. */
  says() {
    const { score = {} } = this.job, s = this.step; if (s) return this.fill(s.do, s.until);
    return ["Done.", ...Object.entries(score).map(([id, x]) => { const good = so({ for: 0, is: { [id]: x } }, this.end!, {}), r = this.sim.readings.find((y) => y.id === id)!; return `${good ? "✓" : "✗"} ${r.label}: ${told(r, this.end![id]!)}${good ? "" : `, wanted ${this.limit(id, x as object)}`}`; })].join("\n");
  }
  /** All of it to read, in the page's panel. */
  panel(): HTMLElement { return h("ol", "cp-job", ...this.job.steps.map((s, i) => h("li", null, h("div", "cp-told", h("h3", null, `${i + 1}. ${this.fill(s.do, s.until)}`), h("p", null, this.fill(s.say, s.until)), s.wrong && h("section", "cp-box cp-wrong", h("h3", null, "What can go wrong"), h("p", null, this.fill(s.wrong, s["wrong-when"]))))))); }
}
