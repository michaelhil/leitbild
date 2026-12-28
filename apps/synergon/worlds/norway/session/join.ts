// Going into a session of the scenario model as a driver: the agent is let in, a session is started or the one named is gone to, a cab is taken, and
// its vehicle is looked at once, so that the page can go to where the session says it is. No page and no picture in here.
import { saidBy, type Held, type Line } from "./line.ts"; import { placeOf, type Place } from "./place.ts"; import { actionOf, dataOf } from "./visual.ts";

/** Where somebody is on this page: metres on the national grid, `turn` in radians to the right of grid north. */
export interface Spot { east: number; north: number; turn: number }
/** A session and the cab taken in it: what `join` found, and what the way is made of. */
export interface Joined { session: string; /** The role. */ cab: string; /** The component the cab is in. */ vehicle: string; /** Where it is now, for the page to go there first. */ at: Spot; label?: string }
export const spotOf = (p: Place): Spot => ({ east: p.east, north: p.north, turn: Math.PI / 2 - p.yaw });
/** Lets the agent in, starts a session of `scenario` or goes to the one named, takes the cab asked for or the first cab that may be taken, and looks
 *  where its vehicle is. A cab is a role in a component whose "3d" visual names an action for hands. */
export async function join(line: Line, ask: { session?: string; scenario?: string; /** The cab to take, and not the first that may be taken. */ role?: string }): Promise<Joined> {
  await line.letIn(); let session = ask.session;
  if (!session) { const a = await line.start(ask.scenario ?? ""); if (!a.done || !a.session) throw new Error(saidBy(a)); session = a.session; }
  const listed = await line.roles(session); if (!listed.done) throw new Error(saidBy(listed));
  const roles = (Array.isArray(listed.seen) ? listed.seen : []) as { name?: string; "may be changed"?: readonly string[]; taken?: unknown }[], tried: string[] = [];
  for (const role of roles) {
    const cab = role.name; if (typeof cab !== "string" || ask.role !== undefined && cab !== ask.role || cab.lastIndexOf("/") <= 0) continue; const inIt = cab.slice(0, cab.lastIndexOf("/"));
    const took = await line.request(session, undefined, cab, "take"); if (!took.done) { tried.push(`${cab}: ${saidBy(took)}`); continue; }
    const seen = await line.send({ do: "look", session, from: cab, component: inIt }), held = seen.done && typeof seen.seen === "object" && seen.seen !== null ? seen.seen as Held : undefined;
    const place = held && placeOf(dataOf(held, "at")), action = held?.of === undefined ? undefined : actionOf(await line.visuals(held.of));
    if (held && place && action) { const label = dataOf(held, "label"); return { session, cab, vehicle: inIt, at: spotOf(place), ...(typeof label === "string" ? { label } : {}) }; }
    await line.request(session, undefined, cab, "leave"); tried.push(`${cab}: it is in nothing that hands can steer, or its vehicle is nowhere yet.`);
  }
  throw new Error(tried.length ? `No cab of this session could be taken. ${tried.join(" ")}` : ask.role ? `This session has no role ${ask.role}.` : "This session has no cab to take.");
}
