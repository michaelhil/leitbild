// The page of a session in another page's frame (`&framed` in its address): a pane beside that page's own view, with the picture from a role's seat
// or from beside a component. The page round it says in the address which session, role and component; this page is then only that: its bar holds the
// session's own way of getting about and nobody else to be, no other place to go to, and no name of the place lies over the picture. The page round
// it tells this one nothing more and hears nothing of it: what is shown comes from the session, as on the page alone.

/** Whether the address asks for the page in a frame. */
export const inFrame = (ask: URLSearchParams): boolean => ask.has("framed");
/** The ways of getting about the page offers: in a frame only the session's own. */
export const waysShown = <W>(framed: boolean, about: readonly W[], own: W): W[] => (framed ? [own] : [...about, own]);
/** What lies over the picture and is left out in a frame, as the page's own style names it: the name of the place. */
export const LEFT_OUT = "#here{display:none!important}";

// Who the person is, in a frame of a page of the site that holds the sessions. A browser sends that site's cookie from no frame of another site, so
// this page would come as another visitor, and a role for one, which the person holds at the page round it, would be full. That page gives a frame
// it holds a proof of the same person instead (apps/leitbild/src/scenario-page/page/for-frames.ts; the words are those of packages/view/src/letting-in.ts):
//   out  { asks: "proof" }            to the page right round this one, and only to the site that holds the sessions, at each address it has (`askedAt`
//                                     in ../public.json): the browser hands it on only where the page round this one is at that address
//   in   { proof, name, until }       from that page and at one of those addresses alone: the proof, the agent's name, and until when it holds, ms since 1970
// The proof is held in the page alone, never in the browser's store, and asked for anew before it ends.

/** A proof as it is given. */
export interface Given { readonly proof: string; readonly name: string; readonly until: number }
/** What is asked of the page round this one; nothing else of this page is told to it. */
export const ASKS = { asks: "proof" } as const;
/** Seconds the page round this one has to answer; seconds after which a proof that was not renewed is asked for again. */
export const GIVES = 5, AGAIN = 300;
/** What a window is used for here. */
export interface Asking { readonly parent: unknown; addEventListener(name: "message", hears: (e: { readonly source: unknown; readonly origin: string; readonly data: unknown }) => void): void; removeEventListener(name: "message", hears: (e: { readonly source: unknown; readonly origin: string; readonly data: unknown }) => void): void; setTimeout(does: () => void, ms: number): unknown }
export const givenIn = (x: unknown): Given | undefined => { const s = x as Partial<Given> | null | undefined; return typeof s === "object" && s !== null && typeof s.proof === "string" && typeof s.name === "string" && typeof s.until === "number" ? { proof: s.proof, name: s.name, until: s.until } : undefined; };
/** Asks the page right round this one for a proof, at each of `sites` and nowhere else. Nothing: it gave none in time. What comes from anywhere else is not read. */
export const askAround = (w: Asking, sites: readonly string[], seconds = GIVES): Promise<Given | undefined> => new Promise((given) => {
  const ends = (its?: Given) => { w.removeEventListener("message", hears); given(its); };
  const hears = (e: { readonly source: unknown; readonly origin: string; readonly data: unknown }) => { const its = e.source === w.parent && sites.includes(e.origin) ? givenIn(e.data) : undefined; if (its) ends(its); };
  w.addEventListener("message", hears); w.setTimeout(() => ends(), seconds * 1000);
  try { for (const site of sites) (w.parent as { postMessage(message: unknown, site: string): void }).postMessage(ASKS, site); } catch { ends(); }
});
/** In how many seconds a proof is renewed: at three quarters of its time, not sooner than in a minute and not later than in eighteen hours, so that
 *  a clock that is wrong makes it neither never nor all the time. */
export const renewedIn = (until: number, now: number): number => Math.min(18 * 3600, Math.max(60, .75 * (until - now) / 1000));
