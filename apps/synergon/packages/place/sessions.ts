// The places that are open now, by their addresses: how many there may be, and when one is forgotten. It knows no sockets: ./serve.ts brings the pages.
import type { Session } from "./session.ts";

/** Places open at once, and pages in one of them; ms that one is kept in which nobody is. */ const MOST = 10, PAGES = 8, KEPT = 3600_000;
/** What somebody reads for whom there is no room. */ export const FULL = "All quarries are in use, or this one is full. Please try again later.";
export class Sessions {
  private readonly open = new Map<string, { session: Promise<Session>; is?: Session; /** Since when nobody is there. */ since: number }>();
  constructor(private readonly begin: (place: string) => Promise<Session>, private readonly clock = () => Date.now()) {}
  get count() { return this.open.size; }
  /** The place at an address, begun if need be. */
  async join(address: string): Promise<Session> {
    this.forget(); const had = this.open.get(address); if (had) { const s = await had.session; if (s.pages >= PAGES) throw new Error(FULL); return s; }
    if (this.open.size >= MOST) { const [oldest] = [...this.open].filter(([, o]) => o.is && !o.is.pages).sort((a, b) => a[1].since - b[1].since); if (!oldest) throw new Error(FULL); this.open.delete(oldest[0]); }
    const o: { session: Promise<Session>; is?: Session; since: number } = { session: this.begin(address.split("/")[0]!), since: this.clock() }; this.open.set(address, o);
    try { return o.is = await o.session; } catch (e) { this.open.delete(address); throw e; }
  }
  /** Somebody has left it. */
  left(session: Session) { for (const [a, o] of this.open) if (o.is === session && !session.pages) { o.since = this.clock(); if (!session.used) this.open.delete(a); } }
  private forget() { for (const [a, o] of this.open) if (o.is && !o.is.pages && this.clock() - o.since > KEPT) this.open.delete(a); }
  /** On by so many seconds, wherever somebody is; whether somebody is anywhere. */
  go(seconds: number) { let any = false; for (const [a, { is }] of this.open) if (is?.pages) { any = true; try { is.go(seconds); } catch (e) { this.open.delete(a); console.error("A quarry stopped:", e); is.end(); } } return any; }
}
