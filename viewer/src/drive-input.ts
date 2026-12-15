// What a person's hands and feet ask of a machine: keys by their place on the keyboard, a game controller in the browser's standard order, a finger
// or the mouse on the drawn levers, all read through the run's own table (Control.by, Setting options' by) into one value for each lever.
// Nothing acts until it has been seen at rest. One device drives, and its name stands there; another takes over when all is at rest.
import type { Control, Setting } from "../../shared/simulation.ts";
import { stick, trigger } from "./gamepad.ts";

/** Seconds a key takes to its full value and back to rest; what it reaches with Shift. */
const RISE = .35, FALL = .15, GENTLE = .5;
export type Device = "Keyboard" | "Mouse" | "Touch" | "Game controller";
export interface Wishes {
  /** One of a setting's positions is asked for; with several, the one after that where it stands. */ choose(setting: string, options: readonly string[]): void;
  /** The run goes on, or waits (that works from any device); without a word, the other of the two. */ play(on?: boolean): void;
  /** The next place to look from. */ view(): void;
  /** The head: to the left and up, -1 to 1. */ look(aside: number, up: number): void;
}
const LOOK = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as const;
/** How a controller's axis or button stands, from nought to one: "axis3", "-axis3" (its negative half), "button7". */
export function reads(pad: Pick<Gamepad, "axes" | "buttons">, name: string): number {
  const [, minus, kind, n] = /^(-?)(axis|button)(\d+)$/.exec(name) ?? [], i = Number(n); if (!kind) return 0;
  if (kind === "button") { const b = pad.buttons[i]; return !b ? 0 : i === 6 || i === 7 ? trigger(b.value) : b.pressed ? 1 : 0; }
  const pair = i - i % 2, v = stick(pad.axes[pair] ?? 0, pad.axes[pair + 1] ?? 0)[i % 2]!; return Math.max(0, minus ? -v : v);
}

export class DriveInput {
  device?: Device; /** Levers that are not at rest and therefore do not act yet. */ held: string[] = [];
  readonly values: Record<string, number> = {};
  private readonly down = new Set<string>(); private readonly seen = new Set<string>(); private readonly hand: Record<string, number> = {}; private readonly ends: [EventTarget, string, EventListener][] = [];
  private buttons = new Set<string>(); private readonly pressing = new Map<string, [string, string[]]>(); private gentle = false; private looking = "";
  constructor(private readonly controls: readonly Control[], settings: readonly Setting[], private readonly wishes: Wishes) {
    for (const s of settings) for (const o of s.options) for (const k of o.by ?? []) { const was = this.pressing.get(k); if (was?.[0] === s.id) was[1].push(o.id); else this.pressing.set(k, [s.id, [o.id]]); } this.rest();
    const keys = new Set(controls.flatMap((c) => c.by.flat())), on = <E extends Event>(at: EventTarget, name: string, run: (e: E) => void) => { at.addEventListener(name, run as EventListener, true); this.ends.push([at, name, run as EventListener]); };
    on<KeyboardEvent>(window, "keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.("input, select, textarea, .cp-read, .cp-notes")) return; this.gentle = e.shiftKey; const turn = e.code in LOOK;
      if (keys.has(e.code) || turn) { e.preventDefault(); if (e.repeat) return; if (turn || this.take("Keyboard")) this.down.add(e.code); if (turn) this.turned(); return; }
      if (e.repeat) return; const s = this.pressing.get(e.code); if (s) { e.preventDefault(); if (this.take("Keyboard")) wishes.choose(...s); }
      else if (e.code === "Escape") wishes.play(false); else if (e.code === "Enter" && !(e.target as Element).closest?.("button, a, summary")) wishes.play(true); else if (e.code === "KeyC") wishes.view();
    });
    on<KeyboardEvent>(window, "keyup", (e) => { this.gentle = e.shiftKey; if (this.down.delete(e.code) && e.code in LOOK) this.turned(); });
    // a window that is left puts all to rest, and the run waits
    const left = () => { this.rest(); wishes.play(false); }; on(window, "blur", left); on(document, "visibilitychange", () => { if (document.hidden) left(); }); on(window, "gamepaddisconnected", () => { if (this.device === "Game controller") left(); });
  }
  /** All levers to rest; each has to be seen there again before it acts. `keep`: the same device goes on driving. */
  rest(keep = false) { this.down.clear(); this.seen.clear(); for (const c of this.controls) this.values[c.signal] = this.hand[c.signal] = 0; if (!keep) this.device = undefined; this.held = []; this.wishes.look(0, 0); }
  private turned() { let a = 0, u = 0; for (const [k, [x, y]] of Object.entries(LOOK)) if (this.down.has(k)) { a += x; u += y; } this.wishes.look(a, u); }
  /** Whether this device drives now: it does already, or all was at rest and it takes over. */
  private take(d: Device): boolean { if (this.device === d) return true; if (this.device && this.controls.some((c) => this.values[c.signal])) return false; this.device = d; this.seen.clear(); return true; }
  /** A hand on a drawn lever, or (nothing) no longer. */
  pull(signal: string, value: number | undefined, by: "Mouse" | "Touch") { if (value === undefined) this.hand[signal] = 0; else if (this.take(by)) this.hand[signal] = value; }
  private pads(): Gamepad[] { try { return [...navigator.getGamepads()].filter((p): p is Gamepad => !!p?.connected && p.mapping === "standard"); } catch { return []; } }      // a page's policy may forbid them
  /** On by so many seconds: what every lever asks for now. */
  step(seconds: number): Readonly<Record<string, number>> {
    const pads = this.pads(), asks = (by: readonly string[]) => Math.max(0, ...pads.flatMap((p) => by.map((n) => reads(p, n)))), now = new Set(pads.flatMap((p) => p.buttons.flatMap((b, i) => b.pressed ? ["button" + i] : [])));
    // the first button only takes over: what it means otherwise counts from the next time
    for (const b of now) if (!this.buttons.has(b)) { const mine = this.device === "Game controller", s = this.pressing.get(b); if (b === "button9") this.wishes.play(); else if (!mine) this.take("Game controller"); else if (b === "button8") this.wishes.view(); else if (s) this.wishes.choose(...s); }
    if (this.device === "Game controller" && !this.pressing.has("button14")) { const a = Number(now.has("button14")) - Number(now.has("button15")); if (String(a) !== this.looking) { this.looking = String(a); this.wishes.look(a, 0); } }
    this.buttons = now; this.held = [];
    for (const { signal, by: [first, last], from, label } of this.controls) {
      const was = this.values[signal]!, on = (by: readonly string[]) => Number(by.some((k) => this.down.has(k)));
      let to = this.device === "Game controller" ? asks(last) - asks(first) : this.device === "Keyboard" ? (on(last) - on(first)) * (this.gentle ? GENTLE : 1) : this.hand[signal]!;
      to = Math.min(1, Math.max(from, to)); if (!to) this.seen.add(signal);
      if (this.device === "Game controller" && !this.seen.has(signal)) { this.held.push(label); to = 0; }
      const way = this.device === "Keyboard" ? seconds / (to * was < 0 || Math.abs(to) < Math.abs(was) ? FALL : RISE) : 2; this.values[signal] = Math.abs(to - was) <= way ? to : was + Math.sign(to - was) * way;
    }
    return this.values;
  }
  dispose() { for (const [at, name, run] of this.ends) at.removeEventListener(name, run, true); }
}
