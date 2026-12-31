// How fine the picture of a driven machine is drawn, so that it moves (drive-stage.ts): coarser by itself where it is slow, finer again where that is easy. And whether a graphics card
// draws it at all. What it does by itself is said on the page, and a person can switch it off. No three.js and no page in here: numbers in, numbers out.

/** How long and how high the picture is drawn, as shares of its full size, step by step. The browser stretches it to its place. */
export const SIDES = [1, .8, .64, .5] as const;
/** The longest time that a driven run goes on from one picture to the next, ms: where a picture takes longer the drive falls behind the clock (component-run.ts). */
export const STRIDE = 100;
/** Milliseconds from picture to picture. Above the first it is slow (fewer than 28 a second; a screen that shows only 30 is not), below the second there is time to spare (more than 50 a
 *  second); what is longer than the third is no picture that took so long but a page that nobody looked at. */
const SLOW = 1000 / 28, EASY = 1000 / 50, GONE = 4000;
/** It is judged by the middle one of so many pictures and so many milliseconds at least; or by a few, where those took so long that nobody should wait for more; so many judgements that all were easy come before it is tried finer; and what a coarser picture
 *  has to save, or else it is not the points that take the time and it goes back. */
const LEAST = 8, SPAN = 1200, LONG = 3000, FEW = 3, CALM = 5, SAVES = .88;
/** After a start or a change the browser makes new pictures ready, and the first ones say nothing: so many of them, and so many milliseconds. */
const FIRST = 3, SETTLES = 700;

export class Pace {
  /** Which of SIDES it is at. */ private at = 0; private gaps: number[] = []; private sum = 0; private skips = FIRST; private rests = SETTLES; private easy = 0;
  /** What it took before the last step to a coarser one, and which step that was from: until the next judgement. */ private before?: { gap: number; at: number };
  /** The finest step that has not been too slow, and the coarsest that is of any use. */ private finest = 0; private coarsest: number = SIDES.length - 1; /** The last step was one to finer. */ private tries = false;
  /** The last judgement: it is slow as it is drawn now; and so slow that the drive falls behind the clock. */ slow = false; late = false;
  /** `on`: it may draw coarser by itself. */
  constructor(public on = true) {}
  /** The share of its full length and height that the picture is drawn at. */
  get side(): number { return this.on ? SIDES[this.at]! : 1; }
  /** One more picture, `gap` milliseconds after the one before. True: `side`, `slow` or `late` is another now. */
  took(gap: number): boolean {
    if (!(gap > 0) || gap > GONE) { this.rest(); return false; }
    if (this.skips > 0 && this.rests > -LONG || this.rests > 0) { this.skips--; this.rests -= gap; return false; }
    this.gaps.push(gap); this.sum += gap; if ((this.gaps.length < LEAST || this.sum < SPAN) && (this.gaps.length < FEW || this.sum < LONG)) return false;
    const mid = this.gaps.sort((a, b) => a - b)[this.gaps.length >> 1]!, told = () => `${this.side} ${this.slow} ${this.late}`, was = told(); this.gaps = []; this.sum = 0; this.judge(mid); return told() !== was;
  }
  /** Nothing is drawn for a while, or something else than before: what was counted is forgotten. */
  rest() { this.gaps = []; this.sum = 0; this.skips = FIRST; this.rests = SETTLES; }
  /** A person lets it, or wants the full picture. */
  let(on: boolean) { if (on === this.on) return; this.on = on; this.anew(); }
  /** The picture has another size, or something else about it has changed: what was learned no longer holds. */
  anew() { this.at = this.finest = this.easy = 0; this.coarsest = SIDES.length - 1; this.before = undefined; this.tries = this.slow = this.late = false; this.rest(); }
  private step(to: number) { this.at = to; this.easy = 0; this.rest(); }
  private judge(gap: number) {
    this.slow = gap > SLOW; this.late = gap > STRIDE; const { before, tries } = this; this.before = undefined; this.tries = false; if (!this.on) return;
    // coarser did not help: something else is slow, and the finer picture costs nothing
    if (before && gap > before.gap * SAVES) { this.coarsest = before.at; this.step(before.at); return; }
    if (this.slow) {
      if (tries) this.finest = this.at + 1;
      if (this.at >= this.coarsest) return;
      // as many points fewer as it is too slow, in one step: a picture that changes three times is looked at instead of the road
      const enough = SIDES.findIndex((s, i) => i > this.at && (s / SIDES[this.at]!) ** 2 <= SLOW / gap), to = Math.min(this.coarsest, enough < 0 ? SIDES.length - 1 : enough); this.before = { gap, at: this.at }; this.step(to); return;
    }
    this.easy = gap < EASY ? this.easy + 1 : 0; if (this.easy >= CALM && this.at > this.finest) { this.tries = true; this.step(this.at - 1); }
  }
}

/** Whether the processor does the drawing and no graphics card, by the name that the browser gives to what draws: such a name is all there is to tell it by. */
export const byProcessor = (name: string) => /swiftshader|basic render|llvmpipe|softpipe|software/i.test(name);
/** That name. It stays on this page. */
export function drawer(g: WebGLRenderingContext | WebGL2RenderingContext): string { const more = g.getExtension("WEBGL_debug_renderer_info"); return String(g.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : g.RENDERER) ?? ""); }

/** The line on the page, and what its button does: nothing where it is drawn as finely as it can be and moves. `card`: a graphics card draws; `on`: it may draw coarser by itself; `late`: the drive falls behind the clock. */
export function paceLine({ card, on, side, slow, late = false }: { card: boolean; on: boolean; side: number; slow: boolean; late?: boolean }): { says: string; button: string } | undefined {
  const behind = late ? " The drive runs slower than life." : "";
  if (on) { if (!card) return { says: `This browser draws without the graphics card, so the picture is ${side < 1 ? "plainer and coarser" : "plainer"}.${behind}`, button: "Full picture" }; return side < 1 ? { says: late ? `Drawn coarser, because it is slow here.${behind}` : "Drawn coarser, so that it moves smoothly.", button: "Full picture" } : undefined; }
  if (!card) return { says: `This browser draws without the graphics card, so it is slow.${behind}`, button: "Make it quicker" }; return slow ? { says: `The full picture is slow here.${behind}`, button: "Make it quicker" } : undefined;
}
