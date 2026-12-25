// Where stone is to be tipped, as the page that sends somebody here says it: `tip=<longitude>,<latitude>,<metres that count>`. Whoever gives the task counts by the same three numbers.
import { national } from "../../packages/ground/frame.ts"; import { written } from "./goal.ts"; import type { Flat } from "./track.ts";

export interface Tip { /** As the address says it. */ readonly said: string; /** On the national grid. */ readonly at: Flat; /** m about it that count. */ readonly within: number }
/** Nothing where the address does not say one whole place. */
export function tipIn(said: string | null): Tip | undefined {
  const all = (said ?? "").split(",").map((n) => n.trim() === "" ? NaN : Number(n)), [lon, lat, within] = all; if (all.length !== 3 || !all.every(Number.isFinite) || Math.abs(lon!) > 180 || Math.abs(lat!) > 90 || within! <= 0) return undefined; return { said: said!, at: national(lon!, lat!), within: within! };
}
/** What its sign says: to somebody at `from` in a machine how far it is, until it counts; to anybody else what it is. */
export const tipSays = ({ at, within }: Tip, from?: Flat) => { const far = from ? Math.hypot(at[0] - from[0], at[1] - from[1]) : 0; return far <= within ? "Tip here" : written(far); };
