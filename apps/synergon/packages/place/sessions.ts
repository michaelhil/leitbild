// The places that are open now, by their addresses: how many there may be, and when one is forgotten. It knows no sockets: ./host.ts brings the pages.
import type { Session } from "./session.ts";

/** Places open at once, and pages in one of them; ms that one is kept in which nobody is. */ const MOST = 3, PAGES = 8, KEPT = 3600_000;
/** The share of the clock that one place may work, and ms beyond that until it is closed: whoever serves it has other visitors too. ms until a closed one may be opened again. */ const SHARE = .5, OVER = 1000, REST = 30_000;
/** ms this thread has worked so far. A time in which the computer did something else is not in it, so a busy computer is no reason to close a place. */ const worked = () => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
/** What somebody reads for whom there is no room. */ export const FULL = "All quarries are in use, or this one is full. Please try again later.", STOPPED = "This quarry had a fault and was closed. It opens again, as it was at first, in half a minute.";
export class Sessions {
  private readonly open = new Map<string, { session: Promise<Session>; is?: Session; /** Since when nobody is there. */ since: number; /** ms it has worked beyond its share. */ over: number }>(); /** Closed because of a fault, and when. */ private readonly closed = new Map<string, number>();
  constructor(private readonly begin: (place: string) => Promise<Session>, private readonly clock = () => performance.now(), private readonly work = worked) {}
  get count() { return this.open.size; }
  /** The place at an address, begun if need be. */
  async join(address: string): Promise<Session> {
    this.forget(); if (this.closed.has(address)) throw new Error(STOPPED); const had = this.open.get(address); if (had) { const s = await had.session; if (s.pages >= PAGES) throw new Error(FULL); return s; }
    if (this.open.size >= MOST) { const [oldest] = [...this.open].filter(([, o]) => o.is && !o.is.pages).sort((a, b) => a[1].since - b[1].since); if (!oldest) throw new Error(FULL); this.open.delete(oldest[0]); }
    const o: { session: Promise<Session>; is?: Session; since: number; over: number } = { session: this.begin(address.split("/")[0]!), since: this.clock(), over: 0 }; this.open.set(address, o);
    try { return o.is = await o.session; } catch (e) { this.open.delete(address); throw e; }
  }
  /** The place at an address if it is open: whoever only asks opens none and keeps none open. */
  at(address: string) { return this.open.get(address)?.is; }
  /** Somebody has left it. */
  left(session: Session) { for (const [a, o] of this.open) if (o.is === session && !session.pages) { o.since = this.clock(); if (!session.used) this.open.delete(a); } }
  private forget() { for (const [a, o] of this.open) if (o.is && !o.is.pages && this.clock() - o.since > KEPT) this.open.delete(a); for (const [a, at] of this.closed) if (this.clock() - at > REST) this.closed.delete(a); }
  /** On by so many seconds, wherever somebody is; whether somebody is anywhere. One that fails, or works too long, is closed; the others go on. */
  go(seconds: number) {
    let any = false; for (const [a, o] of this.open) {
      const { is } = o; if (!is?.pages) continue; any = true; const from = this.work();
      try { is.go(seconds); o.over = Math.max(0, o.over + this.work() - from - seconds * 1000 * SHARE); if (o.over > OVER) throw new Error("it worked too long"); }
      catch (e) { this.open.delete(a); this.closed.set(a, this.clock()); console.error(`The place ${a} was closed:`, e); is.end(); }
    } return any;
  }
}
