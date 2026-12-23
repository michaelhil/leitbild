// The page in another page's frame (`?framed`): no map to start from, and the bar out of sight (it goes on listening to the keys); it waits to be told what to show: where
// the vehicles are (./others.ts draws them all) and which of them to sit in (./ride.ts), by the page round it, which plays the session. The words, both ways (wiki 50-implementation, framed-page):
//   out  { type: "ready" }                                                                    once it listens; whoever hears it tells everything anew
//   in   { type: "set", eye: { from: "seat", vehicle: <id> }, vehicles: [<Place, ./track.ts>, …] }   again whenever a place changes; a vehicle left out is gone
// Only the page round it is heard, and only Leitbild's: whoever else frames this page shows a page that waits.
import { Others } from "./others.ts"; import { Ride } from "./ride.ts"; import { placesIn, seatIn } from "./track.ts"; import { visit } from "./visit.ts";

const LEITBILD = /^(https:\/\/leitbild\.(app|ai)|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/;
export async function framed(files: Parameters<typeof visit>[0]) {
  const others = new Others(), ride = new Ride(others), wait = document.getElementById("wait")!, view = Object.assign(document.createElement("button"), { type: "button", textContent: "From the seat", id: "view" }), style = document.createElement("style");
  style.textContent = "#start, #here, .dr-hud, .dr-says { display: none !important; } #view { position: fixed; right: 12px; top: 12px; } @media (max-height: 340px) { #credits { font-size: 8px; line-height: 1.2; padding: 2px 6px; } #view { right: 6px; top: 6px; padding: 4px 8px; font-size: 12px; } }"; document.head.append(style); view.hidden = true; document.body.append(view);
  ride.turnedTo = (behind) => { view.textContent = behind ? "From the seat" : "From behind"; }; view.onclick = () => { ride.view(); view.blur(); };
  await visit(files, [ride], others); wait.textContent = "Waiting for the ride …"; wait.hidden = false;
  const page = (window as unknown as { visiting: { go(e: number, n: number, title: string): Promise<void> } }).visiting;
  addEventListener("message", (m) => { if (m.source !== window.parent || !LEITBILD.test(m.origin)) return; const all = placesIn(m.data); if (!all) return; others.hear(all); const seat = seatIn(m.data, all); if (!seat || seat === others.seat) return; others.seat = seat; view.hidden = false; void page.go(...others.spot(seat)! as [number, number], ride.title); });
  window.parent.postMessage({ type: "ready" }, "*");
}
