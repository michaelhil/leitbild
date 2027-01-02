// A game controller, in the browser's standard order (https://w3c.github.io/gamepad/#remapping), asked by the names a table uses: "axis0",
// "-axis3", "button7". It knows no page. One controller is read: the one a button of which went down last; and of every device that no list names, its buttons
// by its numbers ("1234:abcd button 7"); and only while the window is in front and no dialog asks something. What has to be let go first, and which device has the levers, is input.ts.
import { devicesMoved, devicesOf } from "@leitbild/view";

/** At rest: a stick up to a quarter off (Microsoft's own games: .24 and .27), a trigger up to .12. */
export const REST = { stick: .25, trigger: .12 };
const past = (v: number, rest: number) => v > rest ? Math.min(1, (v - rest) / (1 - rest)) : 0;
/** A trigger is straight, as a pedal is. */
export const trigger = (v: number) => past(v, REST.trigger);
/** A stick is squared, fine near the middle; a push within 15 degrees of straight is straight. What is no number is at rest. */
export function stick(x: number, y: number): [number, number] { const m = Math.hypot(x, y), r = m < 9 ? past(m, REST.stick) ** 2 : 0, way = (c: number) => Math.sign(c) * past(Math.abs(c), REST.stick) * r; return r ? [way(x / m), way(y / m)] : [0, 0]; }

/** A name that is on a controller; a table's other names are keys and the levers of a station. */
const NAME = /^(-?)(axis|button)(\d+)$/;
const BUTTONS = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L press", "R press", "D-pad ↑", "D-pad ↓", "D-pad ←", "D-pad →"];
/** What a person finds on the controller under a table's name: its letters, and for an axis L or R, the stick; a button of a device that no list names is called by its number; nothing for what is not on one. */
export const padSign = (name: string) => { const other = /^[0-9a-f]{4}:[0-9a-f]{4} button (\d+)$/.exec(name); if (other) return "B" + other[1]; const [, , kind, n] = NAME.exec(name) ?? []; return !kind ? undefined : kind === "button" ? BUTTONS[Number(n)] : Number(n) < 2 ? "L" : "R"; };

/** What is said of one in no standard order, once one of its buttons was pressed: what only lies on the desk is not spoken of. */
export const PAD_STRANGE = "A device is connected that this browser shows with no standard order of buttons. Any of its buttons can be given to what you like: the cog, Set up controls.";
/** One reading: nothing there (or the one that was read is gone), the page not in front, a controller in no standard order, or one that can be used. */
export interface Pad { readonly state: "none" | "away" | "strange" | "ready"; /** Buttons that went down since the last reading. */ readonly pressed: readonly string[]; /** Of one in no standard order: a button of it went down since it is there. */ readonly used?: boolean; /** How far, 0 to 1. */ at(name: string): number }
const none = (state: Pad["state"]): Pad => ({ state, pressed: [], at: () => 0 });
export class PadReader {
  private mine?: number; private down = new Map<number, Set<number>>(); private others: ReadonlyMap<string, number> = new Map(); private used = false;
  constructor(private readonly list = (): readonly (Gamepad | null)[] => { try { return navigator.getGamepads(); } catch { return []; } /* a page's policy may forbid them */ }, private readonly here = () => document.hasFocus() && !document.querySelector("dialog[open]")) {}
  read(): Pad {
    const all = this.list().filter((p): p is Gamepad => !!p?.connected), good = all.filter((p) => p.mapping === "standard"); if (!all.length) this.used = false;
    if (this.mine !== undefined && !good.some((p) => p.index === this.mine)) { this.mine = undefined; return none("none"); }
    if (!good.length || !this.here()) { this.down.clear(); if (good.length || !all.length || !this.here()) { this.others = new Map(); return none(good.length ? "away" : all.length ? "strange" : "none"); } }
    const before = this.others, others = this.others = devicesMoved(devicesOf(all.filter((p) => p.mapping !== "standard"))), fresh = [...others].flatMap(([k, far]) => far && before.get(k) === 0 ? [k] : []);
    if (fresh.length) this.used = true;
    if (!good.length) return { state: "strange", used: this.used, pressed: fresh, at: (name) => others.get(name) ?? 0 };
    let p = good.find((x) => x.index === this.mine) ?? good[0]!, pressed: string[] = [];
    for (const x of good) { const now = new Set(x.buttons.flatMap((b, i) => b.pressed ? [i] : [])), was = this.down.get(x.index) ?? now, went = [...now].filter((i) => !was.has(i)); this.down.set(x.index, now); if (went.length) { p = x; pressed = went.map((i) => "button" + i); } }
    this.mine = p.index; const left = stick(p.axes[0]!, p.axes[1]!), right = stick(p.axes[2]!, p.axes[3]!);
    return { state: "ready", pressed: [...pressed, ...fresh], at(name) { if (name.includes(":")) return others.get(name) ?? 0; const [, minus, kind, d] = NAME.exec(name) ?? [], n = Number(d); if (!kind) return 0; if (kind === "button") return n === 6 || n === 7 ? trigger(p.buttons[n]!.value) : Number(!!p.buttons[n]?.pressed); const v = [...left, ...right][n] ?? 0; return Math.max(0, minus ? -v : v); } };
  }
}
