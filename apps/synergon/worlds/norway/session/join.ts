// Going into a session of the scenario model: the agent is let in, a session is started or the one named is gone to, a role is taken, and what the
// role is in is looked at once, so that the page knows what it is there for and where to go first. No page and no picture in here.
//
// What a role is for on this page, by what the "3d" visual of the component it is in says:
//   hands   the visual names an action for hands: a cab, and the page drives (./way.ts)
//   line    the visual follows a sight, and something in the component tells how its track lies: a train, and the page looks out of it (./on-line.ts)
//   ride    anything else that is drawn: the page goes along with it and only looks (./along.ts). So too a role that is in nothing, as a desk that sees
//           everything: it goes along with the first thing it sees that is drawn, or with the component asked for. A look tells a component and what
//           it contains, so what a desk sees of the whole session does not reach a car on the roads: the page looks deeper, a few components at
//           most, and holds its look on the component the one it goes along with lies in. It then sees that one and what lies beside it.
import { allIn, saidBy, type Held, type Line, type Use } from "./line.ts"; import type { Place } from "./place.ts"; import { actionOf, dataOf, followedOf, shownOf, sightOf, spotIn, trackOf } from "./visual.ts";

/** Where somebody is on this page: metres on the national grid, `turn` in radians to the right of grid north. */
export interface Spot { east: number; north: number; turn: number }
/** A session and the role taken in it: what `join` found, and what a way is made of. */
export interface Joined { session: string; /** The role. */ cab: string; /** The component the role is in, or the one the page goes along with; "": none yet. */ vehicle: string; kind: "hands" | "line" | "ride"; /** Where it is now, for the page to go there first. */ at: Spot; label?: string;
  /** Of a ride: the component the look is held on, where that is not what the role sees by itself. */ looks?: string;
  /** Of a line: the variable that says what can be seen, the one that names the track its front is on, the component that tells the track, and the action that does. */ sight?: string; on?: string; tells?: string; track?: string }
export const spotOf = (p: Place): Spot => ({ east: p.east, north: p.north, turn: Math.PI / 2 - p.yaw });
type Found = Omit<Joined, "session" | "cab">;
/** Looks at most to find what a role may go along with, and how many components deep below what it sees. */ const LOOKS = 30, DEEP = 2;
const labelled = (held: Held) => { const label = dataOf(held, "label"); return typeof label === "string" ? { label } : {}; };

/** What a role that is taken is for: see the head of this file. `wanted`: the component to go along with, and nothing else. */
async function found(line: Line, session: string, role: string, wanted?: string): Promise<Found | undefined> {
  const look = async (component: string) => { const a = await line.send({ do: "look", session, from: role, component }); return a.done && typeof a.seen === "object" && a.seen !== null && !Array.isArray(a.seen) ? allIn(component, (({ name: _, ...use }) => use)(a.seen as Use & { name?: string })) : undefined; };
  const cut = role.lastIndexOf("/"), inIt = cut > 0 ? role.slice(0, cut) : undefined;
  if (inIt !== undefined && wanted === undefined) {
    const all = await look(inIt), held = all?.get(inIt), visuals = held?.of === undefined ? undefined : await line.visuals(held.of), place = held && spotIn(held);
    if (held && visuals) {
      if (place && actionOf(visuals)) return { kind: "hands", vehicle: inIt, at: spotOf(place), ...labelled(held) };
      const sight = sightOf(visuals);
      if (sight) for (const name of held.contains) { const of = all!.get(name)?.of, track = of === undefined ? undefined : trackOf(await line.visuals(of)); if (track) return { kind: "line", vehicle: inIt, at: place ? spotOf(place) : { east: 0, north: 0, turn: 0 }, sight, tells: name, track, ...(followedOf(visuals, "on") === undefined ? {} : { on: followedOf(visuals, "on")! }), ...labelled(held) }; }
      const shown = shownOf(held, visuals); if (shown) return { kind: "ride", vehicle: inIt, at: spotOf(shown.place), ...labelled(held) };
    }
  }
  // in nothing that is drawn, or another component was asked for: the first thing the role sees that is drawn, or that one; what a place contains is
  // looked at after the place itself, level by level, and where one was asked for, the component it lies in first
  const seen = await line.send({ do: "look", session, from: role }), places = (Array.isArray(seen.seen) ? seen.seen : []).flatMap((s: { name?: unknown }) => typeof s.name === "string" ? [s.name] : []);
  const queue = places.map((name) => ({ name, deep: 0 })), sees = (name: string) => places.some((p) => p === "/" || name === p || name.startsWith(p + "/")); if (wanted !== undefined && wanted.lastIndexOf("/") > 0 && sees(wanted)) queue.unshift({ name: wanted.slice(0, wanted.lastIndexOf("/")), deep: DEEP });
  for (let looks = 0; queue.length && looks < LOOKS; looks++) {
    const { name: place, deep } = queue.shift()!, all = await look(place);
    for (const held of all?.values() ?? []) {
      if (held.name !== place && deep < DEEP) queue.push({ name: held.name, deep: deep + 1 }); if (wanted !== undefined && held.name !== wanted || held.of === undefined) continue;
      // what a component contains is told without its parameters in a single look: its label is read from a look at itself
      const shown = shownOf(held, await line.visuals(held.of)); if (shown) return { kind: "ride", vehicle: held.name, at: spotOf(shown.place), ...(places.includes(place) ? {} : { looks: place }), ...labelled(held.name === place ? held : (await look(held.name))?.get(held.name) ?? held) };
    }
  }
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
