// Going into a session of the scenario model: the agent is let in, a session is started or the one named is gone to, a role is taken, and what the
// role is in is looked at once, so that the page knows what it is there for and where to go first. No page and no picture in here.
//
// What a role is for on this page, by what the "3d" visual of the component it is in says:
//   line    the visual follows a sight, and something in the component tells how its track lies: a train, and the page looks out of it (./on-line.ts)
//   hands   the role may request something of it that a lever works for as long as it is held (./levers.ts): a cab, and the page drives (./way.ts)
//   ride    anything else that is drawn: the page goes along with it and only looks (./along.ts). So too a role that is in nothing, as a desk that sees
//           everything: it goes along with the first thing it sees that is drawn, or with the component asked for. A single look tells of what a
//           component contains only what is directly in it; a look held open tells everything in it, however far in. So the page holds one open
//           for a moment and chooses from what that tells. A role whose own visual follows `opens` (a supervisor, a desk) says where it looks from:
//           the page then begins above that point, so high as it says, looking down, and goes along with a component when one is chosen.
import { allIn, saidBy, type Data, type Held, type Line, type Use } from "./line.ts"; import { driven, leversIn } from "./levers.ts"; import { placeOf, type Place } from "./place.ts"; import { dataOf, followedOf, shownOf, sightOf, spotIn, trackOf } from "./visual.ts";

/** Where somebody is on this page: metres on the national grid, `turn` in radians to the right of grid north. */
export interface Spot { east: number; north: number; turn: number }
/** A session and the role taken in it: what `join` found, and what a way is made of. */
export interface Joined { session: string; /** The role. */ cab: string; /** The component the role is in, or the one the page goes along with; "": none yet. */ vehicle: string; kind: "hands" | "line" | "ride"; /** Where it is now, for the page to go there first. */ at: Spot; label?: string;
  /** Of a ride: the point the role says its view opens above, and how many metres above the ground; with `yaw` somebody stands there and looks that way. */ above?: { east: number; north: number; up: number; yaw?: number; /** How far down it looks, degrees, where the role says that: 90 straight down. */ down?: number };
  /** Of a ride: the role is in a component that says where somebody sits in it, and the page begins from there. */ seated?: true;
  /** Of a line: the variable that says what can be seen, the one that names the track its front is on, the component that tells the track, and the action that does. */ sight?: string; on?: string; tells?: string; track?: string }
export const spotOf = (p: Place): Spot => ({ east: p.east, north: p.north, turn: Math.PI / 2 - p.yaw });
type Found = Omit<Joined, "session" | "cab">;
/** ms to wait for the first whole answer of a look held open. */ const FIRST = 8000;
const labelled = (held: Held) => { const label = dataOf(held, "label"); return typeof label === "string" ? { label } : {}; };

/** What a role that is taken is for: see the head of this file. `wanted`: the component to go along with, and nothing else. */
async function found(line: Line, session: string, role: string, wanted?: string): Promise<Found | undefined> {
  const look = async (component: string) => { const a = await line.send({ do: "look", session, from: role, component }); return a.done && typeof a.seen === "object" && a.seen !== null && !Array.isArray(a.seen) ? allIn(component, (({ name: _, ...use }) => use)(a.seen as Use & { name?: string })) : undefined; };
  const cut = role.lastIndexOf("/"), inIt = cut > 0 ? role.slice(0, cut) : undefined;
  if (inIt !== undefined && wanted === undefined) {
    const all = await look(inIt), held = all?.get(inIt), visuals = held?.of === undefined ? undefined : await line.visuals(held.of), place = held && spotIn(held);
    if (held && visuals) {
      const sight = sightOf(visuals);
      if (sight) for (const name of held.contains) { const of = all!.get(name)?.of, track = of === undefined ? undefined : trackOf(await line.visuals(of)); if (track) return { kind: "line", vehicle: inIt, at: place ? spotOf(place) : { east: 0, north: 0, turn: 0 }, sight, tells: name, track, ...(followedOf(visuals, "on") === undefined ? {} : { on: followedOf(visuals, "on")! }), ...labelled(held) }; }
      if (place && driven((await leversIn(line, all!, inIt)).works, inIt)) return { kind: "hands", vehicle: inIt, at: spotOf(place), ...labelled(held) };
      const shown = shownOf(held, visuals); if (shown) return { kind: "ride", vehicle: inIt, at: spotOf(shown.place), ...(shown.seat ? { seated: true as const } : {}), ...labelled(held) };
    }
  }
  // where the role itself says its view opens: from above there, unless a component was asked for
  const own = (await look(role))?.get(role), opens = own?.of === undefined ? undefined : followedOf(await line.visuals(own.of), "opens"), from = opens === undefined ? undefined : dataOf(own!, opens) as { lon?: Data; lat?: Data; up?: Data; turn?: Data; down?: Data } | null | undefined;
  const high = from && typeof from === "object" && typeof from.up === "number" ? placeOf(from as Data) : undefined, above = high && { above: { east: high.east, north: high.north, up: (from as { up: number }).up, ...(typeof from?.turn === "number" ? { yaw: high.yaw } : {}), ...(typeof from?.down === "number" ? { down: from.down } : {}) } };
  if (above && wanted === undefined) return { kind: "ride", vehicle: "", at: { east: high!.east, north: high!.north, turn: typeof from?.turn === "number" ? Math.PI / 2 - high!.yaw : 0 }, ...above, ...labelled(own!) };
  // in nothing that is drawn, or another component was asked for: one look held open over what the role sees tells everything in it; the first of
  // them that is drawn, or the one asked for, is gone along with
  let heard = () => {}; const whole = new Promise<void>((done) => { heard = done; }), watch = await line.watch(session, role, () => heard());
  try {
    await Promise.race([whole, new Promise((late) => setTimeout(late, FIRST))]);
    for (const held of watch.components.values()) {
      if (wanted !== undefined && held.name !== wanted || held.of === undefined) continue;
      const shown = shownOf(held, await line.visuals(held.of)); if (shown) return { kind: "ride", vehicle: held.name, at: spotOf(shown.place), ...above, ...labelled(held) };
    }
  } finally { watch.close(); }
  return undefined;
}

/** Lets the agent in, starts a session of `scenario` or goes to the one named, takes the role asked for or the first that this page can be something
 *  for, and looks what that is. A role that is in no component, as a desk, is taken only when it is asked for by name. */
export async function join(line: Line, ask: { session?: string; scenario?: string; /** The role to take, and not the first that may be taken. */ role?: string; /** The component to go along with. */ component?: string }): Promise<Joined> {
  await line.letIn(); let session = ask.session;
  if (!session) { const a = await line.start(ask.scenario ?? ""); if (!a.done || !a.session) throw new Error(saidBy(a)); session = a.session; }
  const listed = await line.roles(session); if (!listed.done) throw new Error(saidBy(listed));
  const roles = (Array.isArray(listed.seen) ? listed.seen : []) as { name?: string }[], tried: string[] = [];
  for (const { name: role } of roles) {
    if (typeof role !== "string" || (ask.role === undefined ? role.lastIndexOf("/") <= 0 : role !== ask.role)) continue;
    const took = await line.request(session, undefined, role, "take"); if (!took.done) { tried.push(`${role}: ${saidBy(took)}`); continue; }
    const what = await found(line, session, role, ask.component); if (what) return { session, cab: role, ...what };
    await line.request(session, undefined, role, "leave"); tried.push(`${role}: it sees nothing this page can draw${ask.component === undefined ? "" : ` under the name ${ask.component}`}, or that is nowhere yet.`);
  }
  throw new Error(tried.length ? `No role of this session could be taken. ${tried.join(" ")}` : ask.role ? `This session has no role ${ask.role}.` : "This session has no role to take.");
}
