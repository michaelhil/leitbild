// The page in another page's frame (`?framed`): no map to start from, and the bar out of sight (it goes on listening to the keys); it waits to be told what to show. So far it is told one thing: the
// vehicle to sit in, and where that is, by the page round it, which plays the session (./ride.ts draws it). The words, both ways (wiki 50-implementation, framed-page):
//   out  { type: "ready" }                                                                    once it listens; whoever hears it tells everything anew
//   in   { type: "set", eye: { from: "seat", vehicle: <id> }, vehicles: [<Place, ./track.ts>] }   again whenever the vehicle's place changes
// Only the page round it is heard, and only Leitbild's: whoever else frames this page shows a page that waits.
import { Ride } from "./ride.ts"; import { seatIn } from "./track.ts"; import { visit } from "./visit.ts";

const LEITBILD = /^(https:\/\/leitbild\.(app|ai)|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/;
export async function framed(files: Parameters<typeof visit>[0]) {
  const ride = new Ride(), wait = document.getElementById("wait")!, view = Object.assign(document.createElement("button"), { type: "button", textContent: "From the seat", id: "view" }), style = document.createElement("style");
  style.textContent = "#start, #here, .dr-hud, .dr-says { display: none !important; } #view { position: fixed; right: 12px; top: 12px; } @media (max-height: 340px) { #credits { font-size: 8px; line-height: 1.2; padding: 2px 6px; } #view { right: 6px; top: 6px; padding: 4px 8px; font-size: 12px; } }"; document.head.append(style); view.hidden = true; document.body.append(view);
  ride.turnedTo = (behind) => { view.textContent = behind ? "From the seat" : "From behind"; }; view.onclick = () => { ride.view(); view.blur(); };
  await visit(files, [ride]); wait.textContent = "Waiting for the ride …"; wait.hidden = false;
  const page = (window as unknown as { visiting: { go(e: number, n: number, title: string): Promise<void> } }).visiting; let begun = false;
  addEventListener("message", (m) => { if (m.source !== window.parent || !LEITBILD.test(m.origin)) return; const p = seatIn(m.data); if (!p) return; ride.hear(p); if (begun) return; begun = true; view.hidden = false; void page.go(...ride.spot()!, ride.title); });
  window.parent.postMessage({ type: "ready" }, "*");
}
