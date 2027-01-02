// What a person's hands and feet ask of a machine: keys by their place on the keyboard, a game controller (gamepad.ts), a finger or the mouse on the
// drawn levers, all read through the run's own table (Control.by, Setting options' by) into one value for each lever. One rule for all of them: a lever
// acts from the moment it leaves its rest until it is back there, or until the controller takes over from the others or they from it. Then all of the first has to be
// let go. Keys and fingers (or the mouse) work together: each lever goes as far as the one of them that is further from rest.
// A key, a button or a lever of the machine also starts a run that waits, and acts at once: nobody has to find Start first. Escape stops, so it starts nothing.
// While the screen shows the simple way the keyboard is the simple way: W A S D are the arrows, and a key of the real levers does nothing, but for the levers
// that the table gives the simple way too; and a controller's left stick is the arrows too. Where the table gives W, A, S or D itself to such a lever they are not the arrows (`apart`): what is driven has both, each its own. Nor are
// they where the arrows turn the look and nothing is driven: W A S D never move a camera.
import type { JobStep } from "../../shared/job.ts";
import { HAND, type Control, type Setting } from "../../shared/simulation.ts";
import { PadReader } from "./gamepad.ts";
import { Keys } from "./keys.ts";

/** What a key reaches with Shift. */
const GENTLE = .5;
/** So far has a stick (past half way) or a trigger to go to start a run that waits: a worn one on the table does not. */
const WAKES = .2;
export type Device = "Keyboard" | "Mouse" | "Touch" | "Game controller";
export interface Wishes {
  /** One of a setting's positions is asked for; with several, the one after that where it stands. */ choose(setting: string, options: readonly string[]): void;
  /** The run goes on, or waits; without a word, the other of the two. */ play(on?: boolean): void;
  /** The next place to look from. */ view(): void;
  /** The head: to the left and up, -1 to 1. */ look(aside: number, up: number): void;
}
/** What every machine has, and no table may name: where the head turns, to go on or wait, the next view, the sound; and what goes on while it waits. */
const LOOK = ["button14", "button15"] as const, PLAY = ["Enter", "button9"], VIEW = ["KeyC", "button8"], SOUND = "KeyM", GO = "button0";
export const FIXED = [...LOOK, ...PLAY, ...VIEW, SOUND];
/** The simple way, on every machine: the arrow keys and the digits, and W A S D, by their place on the keyboard, as the arrows; and the keys of a lever the table gives it (Control.simple).
 *  Everything else is the real one. */
export const EASY = /^(Arrow|Digit)/, onKeyboard = (k: string) => !/^-?(axis|button|station:|[0-9a-f]{4}:)/.test(k), ARROW: Readonly<Record<string, string>> = { KeyW: "ArrowUp", KeyA: "ArrowLeft", KeyS: "ArrowDown", KeyD: "ArrowRight" };
/** In the simple way a controller is that too: its left stick is the arrows, as W A S D are, and a lever that the simple way has stays where it is on it. In a lesson that is driven so
 *  nothing else of it is left but its left trigger, the brake, and its buttons for the digits; the right trigger goes ahead. And Escape, which many press to leave a full screen, only lets the run wait there. */
const EASY_PAD: Readonly<Record<string, readonly string[]>> = { ArrowUp: ["-axis1", "button7"], ArrowDown: ["axis1"], ArrowLeft: ["-axis0"], ArrowRight: ["axis0"], Space: ["button6"], Digit1: ["button0"], Digit2: ["button2"], Digit3: ["button3"], Digit4: ["button12"], Digit5: ["button13"] };
export const easyPad = (by: readonly string[]) => by.filter((k) => !/^-?(axis|button)|^Escape$/.test(k)).flatMap((k) => [k, ...EASY_PAD[k] ?? []]);
/** The stick and the half of it that the simple way gives an arrow key, as for a guest with a controller: the arrows are the left stick. */
export const stickOf = (k: string) => EASY_PAD[k]?.filter((x) => x.includes("axis")) ?? [];
/** A lever that only the simple way has: the table gives it the arrows itself. Where a machine has one, its real levers are another way to drive it; where it has none, there is one way. */
const plain = (c: Control) => !c.lever && c.by.flat().some((k) => k.startsWith("Arrow"));
export const twoWays = (controls: readonly Control[]) => controls.some(plain);
/** The simple way of a table: whether its letters are `apart`, the keys of its levers that the simple way has too, which keys are read in it, and what works a lever or a switch there. */
export function easily(controls: readonly Control[], settings: readonly Setting[]) {
  // Space where a switch has it: it stops, on every machine and in every way
  const own = new Set([...controls.filter((c) => c.simple).flatMap((c) => c.by.flat()).filter(onKeyboard), ...settings.some((s) => s.options.some((o) => o.by?.includes("Space"))) ? ["Space"] : []]);
  const apart = Object.keys(ARROW).some((k) => own.has(k)) || controls.some((c) => c.signal === "camera-round" && c.by.flat().some((k) => k.startsWith("Arrow"))), has = (k: string) => EASY.test(k) || own.has(k);
  const easy = (c: Control, by: readonly string[]) => [...new Set([...by.filter((k) => onKeyboard(k) || c.simple || by.some((x) => EASY.test(x))), ...apart ? [] : by.flatMap(stickOf)])], keys = (by: readonly string[]) => by.filter((k) => !onKeyboard(k) || has(k));
  /** With the letters that are the arrows, each before its arrow. */ const lettered = (by: readonly string[]) => by.flatMap((k) => { const l = apart ? undefined : Object.keys(ARROW).find((x) => ARROW[x] === k); return l ? [l, k] : [k]; });
  return { apart, has, keys, ends: (c: Control): Control["by"] => [easy(c, c.by[0]), easy(c, c.by[1])], names: (c: Control): Control["by"] => [lettered(keys(easy(c, c.by[0]))), lettered(keys(easy(c, c.by[1])))] };
}
/** What one's own keys say of a table (./own.ts): a name somebody gave counts in the simple way too; `easy`: what works each lever and position there, where the two ways have keys of their own. */
export interface Changes { readonly given: ReadonlySet<string>; readonly explicit: boolean }
type Eased = { readonly easy?: Control["by"] }; type EasedOption = { readonly easy?: readonly string[] };
/** Whether a lesson is driven the simple way: its steps use a lever of it. In every other lesson of a machine with two ways the simple one is not there, for it would do the steps by itself. */
export const simply = (steps: readonly JobStep[], controls: readonly Control[]) => controls.some((c) => plain(c) && steps.some((s) => s.show?.includes(c.signal) || c.signal in (s.until?.is ?? {})));

export class DriveInput {
  /** What moved a lever last, or, while none is held, what was touched last: the screen shows its signs. */ device?: Device;
  /** The screen shows the simple way: a key is what it is there, and one that is not there does nothing. */ simple = false;
  /** Levers of this device that have to be let go before they act. */ held: string[] = [];
  /** What the page knows of a controller. */ pad: "none" | "away" | "strange" | "ready" = "none"; /** One in no standard order has been used. */ used = false;
  readonly values: Record<string, number> = {};
  /** The letters W A S D are not the arrows here: they have levers of their own, or the arrows only turn the look, which no letter does. */ readonly apart: boolean;
  /** Keys that are down, picture by picture, so that a tap shorter than one is still seen; and the name each was taken for when it went down. */ private readonly down = new Keys(); private readonly names = new Map<string, string>(); private readonly hand: Record<string, number> = {}; private by: Device = "Mouse"; private gentle = false; private looking = 0; private playing = false;
  /** Names seen at rest, and names that act; levers a finger or the mouse moved last, which follow it at once and go back so. */ private readonly rested = new Set<string>(); private readonly acts = new Set<string>(); private readonly quick = new Set<string>(); private readonly paced = new Set<string>();
  /** Drawn levers taken hold of since the last picture, and those of them let go again before one: they go back after it. */ private readonly unseen = new Set<string>(); private readonly gone = new Set<string>();
  /** Whether a key is read in the simple way. */ private readonly plain: (k: string) => boolean;
  /** What moves each lever towards its ends, opened and in the simple way. */ private readonly ways: readonly { c: Control; real: Control["by"]; easy: Control["by"] }[];
  private readonly pressing = new Map<string, [string, string[]]>(); private readonly easyPressing: Map<string, [string, string[]]>; private readonly ends: (() => void)[] = [];
  constructor(private readonly controls: readonly Control[], settings: readonly Setting[], private readonly wishes: Wishes, private readonly from = new PadReader(), /** Seconds a key takes to move a lever to its end, and back. */ private readonly pace: { readonly rise: number; readonly fall: number } = HAND, changes: Changes = { given: new Set(), explicit: false }) {
    const way = easily(controls, settings), { given, explicit } = changes, list = (into: Map<string, [string, string[]]>, of: (o: Setting["options"][number]) => readonly string[] | undefined) => { for (const s of settings) for (const o of s.options) for (const k of of(o) ?? []) { const was = into.get(k); if (was?.[0] === s.id) was[1].push(o.id); else into.set(k, [s.id, [o.id]]); } return into; };
    // where somebody has keys of their own every key is what it says, and W A S D are not read as the arrows
    this.apart = way.apart || explicit || given.size > 0; this.ways = controls.map((c: Control & Eased) => ({ c, real: c.by, easy: explicit ? c.easy ?? [[], []] : way.ends(c) }));
    list(this.pressing, (o) => o.by); this.easyPressing = explicit ? list(new Map(), (o) => (o as EasedOption).easy) : this.pressing;
    const inEasy = new Set([...this.ways.flatMap((w) => w.easy.flat()), ...this.easyPressing.keys()]); this.plain = explicit ? (k) => inEasy.has(k) : (k) => way.has(k) || given.has(k);
    const levers = new Set(this.ways.flatMap((w) => [...w.real, ...w.easy].flat())), /* Shift is for less, unless it is a key of the table itself */ soft = (e: KeyboardEvent) => e.shiftKey && !levers.has("ShiftLeft"), on = <E extends Event>(at: EventTarget, name: string, run: (e: E) => void) => { at.addEventListener(name, run as EventListener, true); this.ends.push(() => at.removeEventListener(name, run as EventListener, true)); };
    on<KeyboardEvent>(window, "keydown", (e) => {
      const at = e.target as Element, k = this.simple && !this.apart ? ARROW[e.code] ?? e.code : e.code; if (e.metaKey || e.ctrlKey || e.altKey || /* its keys are the dialog's */ document.querySelector?.("dialog[open]") || at.closest?.("input, select, textarea, .cp-read, .cp-notes") || k === "Enter" && at.closest?.("button, a, summary")) return; this.gentle = soft(e);
      const lever = levers.has(k) && this.mine(k) && !(explicit && this.presses(k)); if (!this.playing && !e.repeat && k !== "Escape" && (lever || this.presses(k) && this.mine(k))) this.wake();
      if (lever) { e.preventDefault(); this.names.set(e.code, k); this.down.add(e.code); } else if (!e.repeat && this.press(k, "Keyboard")) e.preventDefault();
    });
    on<KeyboardEvent>(window, "keyup", (e) => { this.gentle = soft(e); this.down.delete(e.code); });
    const left = () => this.leave();
    // the window itself is left: what is listened to here also hears every button that another one takes the keyboard from
    on(window, "blur", (e) => { if (e.target === window) left(); }); on(document, "visibilitychange", () => { if (document.hidden) left(); }); this.begin();
  }
  /** Nobody is at it any more: everything is let go, and it waits. */
  leave() { this.down.clear(); for (const s in this.hand) this.hand[s] = 0; this.wishes.play(false); }
  /** Whatever drives or moves something, pressed while the run waits, starts it: a key, a drawn lever or a button. */
  wake() { if (!this.playing) this.wishes.play(this.playing = true); }
  /** Another run: what is held has to be let go first. */
  begin() { this.rested.clear(); this.acts.clear(); this.quick.clear(); for (const c of this.controls) this.values[c.signal] = 0; }
  /** Whether a key of the table is read now: in the simple way only those of the simple way. */
  private mine(k: string) { return !this.simple || this.plain(k); }
  /** What a key or button of a switch is for now. */
  private presses(k: string) { return (this.simple ? this.easyPressing : this.pressing).get(k); }
  /** A key or button that went down: what it is for, from any device at any time; while the run waits only to go on and the view. */
  private press(k: string, by: Device): boolean {
    const s = by !== "Keyboard" || this.mine(k) ? this.presses(k) : undefined; if (!this.acts.size) this.device = by;
    if (PLAY.includes(k) || k === GO && !this.playing) this.wishes.play(); else if (VIEW.includes(k)) this.wishes.view(); else if (s) { if (this.playing) this.wishes.choose(...s); } else if (k === "Escape") this.wishes.play(false); else return false; return true;
  }
  /** A hand on a drawn lever, or (nothing) no longer; `paced`: it moves the lever as a key does, a button held for a pedal. */
  pull(signal: string, value: number | undefined, by: "Mouse" | "Touch", paced = false) { if (value !== undefined) { this.wake(); this.unseen.add(signal); this.gone.delete(signal); } else if (this.unseen.has(signal)) { this.gone.add(signal); return; } this.by = by; this.hand[signal] = value ?? 0; if (paced) this.paced.add(signal); else this.paced.delete(signal); }
  /** On by so many seconds: what every lever asks for now. Nothing while the run waits. */
  step(seconds: number, playing: boolean): Readonly<Record<string, number>> {
    const pad = this.from.read(), was = this.pad, keys = new Set([...this.down.picture()].map((k) => this.names.get(k)!)), far = (k: string) => k.startsWith("hand ") ? Math.abs(this.hand[k.slice(5)] ?? 0) : keys.has(k) ? 1 : pad.at(k); this.playing = playing; this.pad = pad.state; this.used = !!pad.used; if (was !== pad.state) this.rested.clear();
    if (pad.state === "ready" && was === "none" && !this.acts.size) this.device = "Game controller"; if (playing && this.device === "Game controller" && pad.state !== "ready") if (was === "ready") this.wishes.play(false); else if (pad.state !== "strange") this.device = undefined;      // gone, and somebody goes on without it
    for (const b of pad.pressed) { if (!playing && b !== GO && this.presses(b)) this.wake(); this.press(b, "Game controller"); }
    const look = far(LOOK[0]) - far(LOOK[1]); if (look !== this.looking) this.wishes.look(this.looking = look, 0);
    const all = this.ways.map(({ c, real, easy }) => { const by = this.simple ? easy : real; return { c, by, names: [...by.flat(), "hand " + c.signal] }; }), of = (k: string): Device => k.startsWith("hand ") ? this.by : onKeyboard(k) ? "Keyboard" : "Game controller"; this.held = [];
    for (const { names } of all) for (const k of names) if (!far(k)) { this.acts.delete(k); this.rested.add(k); } else if (!playing) { if (of(k) === "Game controller" && this.rested.has(k)) { if (far(k) > WAKES) this.wake(); } else { this.acts.delete(k); this.rested.delete(k); } } else if (this.rested.delete(k)) { if (this.device !== of(k) && [this.device, of(k)].includes("Game controller")) this.acts.clear(); this.device = of(k); this.acts.add(k); }
    for (const { c: { signal, label, from }, by: [first, last], names } of all) {
      if (names.some((k) => far(k) && !this.acts.has(k) && of(k) === this.device)) this.held.push(label);
      // a key moves its lever as fast as a hand does; a controller and a finger move it at once
      const most = (by: readonly string[]) => Math.max(0, ...by.map((k) => this.acts.has(k) ? far(k) : 0)), pad = this.device === "Game controller", stands = this.values[signal]!, hand = this.acts.has("hand " + signal) ? this.hand[signal]! : 0;
      const pressed = (most(last) - most(first)) * (!pad && this.gentle ? GENTLE : 1), finger = Math.abs(hand) > Math.abs(pressed), to = Math.max(from, finger ? hand : pressed); if (finger && !this.paced.has(signal)) this.quick.add(signal); else if (pressed || finger) this.quick.delete(signal);
      const way = pad || this.quick.has(signal) ? 2 : seconds / (to * stands < 0 || Math.abs(to) < Math.abs(stands) ? this.pace.fall : this.pace.rise); this.values[signal] = Math.abs(to - stands) <= way ? to : stands + Math.sign(to - stands) * way;
    }
    for (const s of this.gone) this.hand[s] = 0; this.gone.clear(); this.unseen.clear(); return this.values;
  }
  dispose() { for (const end of this.ends) end(); }
}
