// Moving a component's joints on its page: one row a joint, the same in the panel and in the card in the picture; the card itself; and the
// hand that drags the chosen part. Which joint is which, and what its ends are called, comes from the model; nothing here knows one by name.
import type { Object3D } from "three";
import { leaders as ahead } from "../../shared/pose.ts";
import type { RoomJoint } from "../../shared/room.ts";
import { adjWords } from "../../shared/words.ts";
import type { ComponentView } from "./component-view.ts";
import { projectedGrab, type GrabAxis, type GrabJoint } from "./direct-grab.ts";
import { button, h } from "../../packages/bar/dom.ts";
import { iconAction } from "./room-controls.ts";
import { sliderRow } from "./room-slider.ts";

export type Values = Record<string, number>;
/** What the page does with new values: shows them while a hand is on them (`live`), keeps them when it lets go (`rest`), or goes there before the eyes (`go`). */
export type Change = (values: Values, how: "live" | "rest" | "go") => void;
/** The joints a person sets that move this one: itself, or what leads it, however many there are in between. */
export function leaders<J extends Pick<RoomJoint, "id" | "follows">>(j: J, all: readonly J[]): J[] {
  return j.follows ? ahead(j.follows).flatMap((id) => all.filter((x) => x.id === id)).flatMap((x) => leaders(x, all)) : [j];
}

/** One joint: what its ends are called (pressed, it goes all the way), a slider, and its value, which can be typed. */
export function moveRow(j: RoomJoint, name: string, now: number, change: Change): HTMLElement {
  const word = adjWords(j)[0]!, turns = j.type === "revolute", span = j.upper - j.lower, unit = turns ? "°" : span < .1 ? "mm" : "cm", k = turns ? 180 / Math.PI : unit === "mm" ? 1000 : 100;
  const to = (n: number): Values => ({ [j.id]: Math.min(j.upper, Math.max(j.lower, n / k)) }), ends: [HTMLButtonElement, number][] = [];
  const at = (n: number) => { for (const [b, end] of ends) b.setAttribute("aria-pressed", String(Math.abs(n / k - end) < span / 500)); };
  // a hundred steps from end to end, the last a hair short of the end, so that a browser does not count it as past it
  const { row, range, set } = sliderRow({ key: j.id, label: name, unit, value: now * k, step: span * k / 100 * (1 - 1e-9), digits: Math.max(0, Math.ceil(1 - Math.log10(span * k / 10))), low: j.lower * k, high: j.upper * k, min: j.lower * k, max: j.upper * k },
    async (n) => { change(to(n), "go"); at(n); return true; },
    (read, reset) => ({ update() { change(to(read()), "live"); at(read()); }, commit() { change(to(read()), "rest"); }, cancel() { reset(); change({ [j.id]: now }, "live"); at(now * k); } }), j.id);
  row.classList.add("cp-row"); row.dataset.joint = j.id; if (word.flip) range.dir = "rtl";      // its upper end is the word on the left
  if (word.lo !== "less") for (const [text, end] of [[word.lo, word.flip ? j.upper : j.lower], [word.hi, word.flip ? j.lower : j.upper]] as const) {
    const b = button(text[0]!.toUpperCase() + text.slice(1), () => set(end * k), "cp-end"); ends.push([b, end]); if (ends.length === 1) range.before(b); else range.after(b);
  }
  at(now * k); return row;
}

/** One setting of the whole model: a slider in metres or degrees with the steps the model names, or a button a choice. */
export function settingRow(j: RoomJoint, name: string, now: number, change: Change): HTMLElement {
  const { step = 1, choices } = j.setting!, turns = j.type === "revolute", k = turns ? 180 / Math.PI : 1, to = (n: number): Values => ({ [j.id]: Math.min(j.upper, Math.max(j.lower, n / k)) });
  if (choices) {
    const all = choices.map(([text, value]) => { const b = button(text, () => { for (const x of all) x.setAttribute("aria-pressed", String(x === b)); change({ [j.id]: value }, "go"); }, "cp-end"); b.setAttribute("aria-pressed", String(Math.abs(now - value) < 1e-4)); return b; });
    const row = h("div", "rm-adjust-row cp-row cp-choices", h("span", "rm-adjust-name", name), h("div", null, ...all)); row.dataset.joint = j.id; row.role = "group"; row.setAttribute("aria-label", name); return row;
  }
  const { row } = sliderRow({ key: j.id, label: name, unit: turns ? "°" : "m", value: now * k, step, digits: step < 1 ? 1 : 0, low: j.lower * k, high: j.upper * k, min: j.lower * k, max: j.upper * k },
    async (n) => { change(to(n), "go"); return true; }, (read, reset) => ({ update() { change(to(read()), "live"); }, commit() { change(to(read()), "rest"); }, cancel() { reset(); change({ [j.id]: now }, "live"); } }), j.id);
  row.classList.add("cp-row"); row.dataset.joint = j.id; return row;
}

/** What the card shows. Without rows it names the parts that move. */
export interface Shown { title: string; by?: string; names: Node[]; rows: HTMLElement[]; back?: () => void; built?: () => void; close: () => void }
export function moveCard({ title, by, names, rows, back, built, close }: Shown): Node[] {
  const head = h("strong", null, title); head.title = title;
  return [h("header", null, back && iconAction("All that moves", back, "back"), head, built && iconAction("As built", built, "undo"), iconAction("Close", close, "close")),
    ...(by ? [h("p", null, by)] : []), h("div", rows.length ? "cp-rows" : "cp-names", ...(rows.length ? rows : names))];
}

/** The hand on the chosen part: it moves by what leads the joints above the point that was hit (by the first, where several do), each trial
 *  posing the whole model, so that whatever follows goes along. `pose`: where the joints in `may` stand now. */
export function holdPart(view: ComponentView, part: string, may: readonly string[], pose: () => Values, change: Change): ComponentView["grab"] {
  return (hit, camera, wide, high) => {
    const { objects, asset: { manifest: { joints } } } = view.placed!, now = pose(), chain: GrabJoint<GrabAxis>[] = [], met: string[] = []; let within = false, axes: GrabAxis[] | undefined;
    for (let o: Object3D | null = hit.object; o; o = o.parent) {
      within ||= o === objects.get(part);
      const id = o.userData.id, j = joints.find((x) => x.id === id), lead = j && leaders(j, joints).find((x) => may.includes(x.id)); if (!j || !lead || met.includes(lead.id)) continue; met.push(lead.id);
      chain.push({ child: j.child, slide: j.type === "prismatic", axes: [{ lo: lead.lower, hi: lead.upper, value: () => now[lead.id]!, trial: (v) => { now[lead.id] = v; view.posed(now); } }] });
    }
    const plan = within && projectedGrab(hit.object, hit.point, camera, wide, high, chain, 4); if (!plan) return undefined;
    const was = { ...now }, moved = () => Object.fromEntries(met.filter((id) => now[id] !== was[id]).map((id) => [id, now[id]!]));
    return { move(dx, dy, x, y) { axes ??= plan.choose(dx, dy); plan.follow(axes, x, y); change(moved(), "live"); }, end(keep) { if (keep) change(moved(), "rest"); else change(was, "live"); } };
  };
}
