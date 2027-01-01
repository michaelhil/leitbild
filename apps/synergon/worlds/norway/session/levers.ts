// The levers of a vehicle of a session: what a role may request of it, and of the components in it, that a lever works. Each definition says with a word which
// lever that is (`lever`, packages/view); the keys and the sticks are those of the house (../../../packages/bar/levers.ts). No name of an engine, a definition or an
// action stands here. What goes back by itself is a request held open for as long as it is moved, everything else a request that ends.
import { createHand, drawnOf, kindsOf, type Work, worksOf } from "@leitbild/view"; import { signalOf, tableOf } from "../../../packages/bar/levers.ts"; import type { Control } from "../../../shared/simulation.ts"; import { LOOKS } from "../ride.ts";
import type { Joined } from "./join.ts"; import { saidBy, type Held, type Line } from "./line.ts";

/** ms between two words of a lever that moves on, at least. What is taken hold of, and what is let go, is said at once. */ const SOON = 33;
/** How finely a lever's place is said, so that a hand that only trembles says nothing. */ const STEP = .05;

/** Everything a lever works on a vehicle and in it, as far as the role may request it, and what it is of. */
export async function leversIn(line: Line, components: ReadonlyMap<string, Held>, vehicle: string): Promise<{ works: readonly Work[]; ofs: readonly string[] }> {
  const it = components.get(vehicle), all = [it, ...(it?.contains ?? []).map((inner) => components.get(inner))].flatMap((h) => h?.of === undefined ? [] : [{ name: h.name, of: h.of, may: h["may be requested"] ?? [] }]);
  return { works: (await Promise.all(all.map(async ({ name, of, may }) => worksOf(name, await line.actions(of), (action) => may.includes(action))))).flat(), ofs: it?.of === undefined ? [] : kindsOf(it.of, await line.kinds(it.of)) };
}
/** Whether hands can drive it: something of its own goes back by itself when it is let go. */
export const driven = (works: readonly Work[], vehicle: string) => works.some((w) => w.held && w.component === vehicle);

export class Levers {
  /** What the bar has: the levers, and the look on the keys and the stick that are left. */ readonly controls: readonly Control[];
  private readonly hand: ReturnType<typeof createHand>; private readonly works: readonly Work[]; private readonly moved = new Map<string, number>(); private movedAt = -Infinity;
  /** `tell`: what is answered is said there. `opens`: called when a hand is laid on. */
  constructor(line: Pick<Line, "hold" | "request">, { session, cab }: Pick<Joined, "session" | "cab">, hand: { works: readonly Work[]; ofs: readonly string[] }, tell: (text: string, seconds?: number) => void, opens: () => void = () => {}) {
    this.controls = tableOf(hand, LOOKS); this.works = hand.works.filter((w) => hand.works.find((x) => x.lever === w.lever) === w);
    this.hand = createHand({
      opens: (component, action, sent, hears) => { opens(); return line.hold(session, cab, component, action, sent, (a) => hears(a as never)); },
      presses: (component, action, sent) => void line.request(session, cab, component, action, sent).then((a) => tell(saidBy(a), 6), () => tell(`"${action}" did not reach the session.`)),
      refused: (a) => tell(saidBy(a)),
    });
    this.hand.takes(hand);
  }
  /** How far each lever of the table is moved now, -1 to 1. */
  feels(at: Readonly<Record<string, number>>, now = performance.now()) {
    const soon = now - this.movedAt < SOON; let said = false;
    for (const work of this.works) {
      const v = Math.round((at[signalOf(work.lever)] ?? 0) / STEP) * STEP || 0, was = this.moved.get(work.lever) ?? 0; if (v === was || soon && v && was && Math.sign(v) === Math.sign(was)) continue;
      this.moved.set(work.lever, v); said = true; const end = (e: 0 | 1, far: number) => this.hand.moves(drawnOf({ work, end: e }), far);
      // the end that is left is let go first, but not before the other is taken: between them nothing would be held, and the request would end
      if (v > 0) { end(1, v); if (was < 0) end(0, 0); } else if (v < 0) { end(0, -v); if (was > 0) end(1, 0); } else end(was > 0 ? 1 : 0, 0);
    }
    if (said) this.movedAt = now;
  }
  /** Every hand is off. */
  off() { this.moved.clear(); this.hand.off(); }
}
