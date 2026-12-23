// Leitbild's own map (the house's packages/map, on the style and tiles Leitbild serves) as this page needs it: seen from straight above, with the land's relief under the roads,
// towns named from afar, and a mark. A script of its own, which ./atlas.ts loads when the map comes in sight, so that nobody who does not pick a spot waits for it.
import { createBaseMap, Marker, type MapLibreMap } from "@shared/map"; import { mapSheet } from "@shared/map/sheet"; import { lonLat, mercator, national } from "../../packages/ground/frame.ts"; import type { AtlasFiles, Mark, Place } from "./atlas.ts";
/** Zoom: the first at which every street is drawn; a spot that is shown is shown from here or nearer. */ const STREETS = 13;
/** West, south, east and north of the mainland. */ const NORWAY: [number, number, number, number] = [4.3, 57.7, 31.2, 71.3];
document.head.prepend(Object.assign(document.createElement("style"), { textContent: `${mapSheet}
.own-mark { padding: 4px 10px; min-height: 32px; border: 0; border-radius: 16px; background: #1f5673; color: #fff; font: 600 13px/1.2 system-ui, sans-serif; box-shadow: 0 1px 4px #0006; } .own-mark:hover { background: #17435a; }` }));
const there = ([east, north]: Place) => lonLat(...mercator(east, north)) as [number, number];
/** What this page adds to Leitbild's style: relief from the height tiles the ground is made of, drawn over the fields and woods and under the water and the roads; and the
 *  cities and towns of the tiles, written as Leitbild writes a place, at the levels where it names none yet. */
function add(map: MapLibreMap, heights: string) {
  map.addSource("relief", { type: "raster-dem", tiles: [`${heights}{z}/{x}/{y}.webp`], encoding: "terrarium", tileSize: 1024, maxzoom: 12 });
  map.addLayer({ id: "relief", type: "hillshade", source: "relief", paint: { "hillshade-exaggeration": .45, "hillshade-shadow-color": "#4d5a52", "hillshade-highlight-color": "#ffffff", "hillshade-accent-color": "#4d5a52" } }, "water");
  const place = map.getStyle().layers.find((l) => l.id === "place-label"); if (place?.type !== "symbol") return;
  map.addLayer({ ...place, id: "towns", minzoom: 0, maxzoom: place.minzoom ?? 8, filter: ["in", ["get", "class"], ["literal", ["city", "town"]]], layout: { ...place.layout, "symbol-sort-key": ["get", "rank"], "text-size": ["match", ["get", "class"], "city", 14, 12] } });
  map.setFilter("overview-labels", ["==", ["get", "kind"], "country"]);
}
/** Draws the map in `element`, at a spot if there is one, else the whole country. `covered`: the part of it, in pixels, that lies under the page's panel. */
export function open(element: HTMLElement, files: AtlasFiles & { heights: string }, spot: Place | undefined, covered: () => { left: number; top: number }, pick: (spot: Place) => void, came: (all: boolean) => void, marks: readonly Mark[]) {
  const full = (path: string) => new URL(path, document.baseURI).href, free = () => ({ right: 0, /* the credits */ bottom: 40, ...covered() });
  const { map, destroy } = createBaseMap({ element, styleUrl: full(files.style), workerUrl: full(files.worker), flat: true, attributionControl: false, doubleClickZoom: false, minZoom: 2, maxZoom: 17, locale: { "Map.Title": "Map of Norway: click to pick a spot" }, bounds: NORWAY, fitBoundsOptions: { padding: free() } });
  const mark = new Marker({ color: "#b3261e" }), put = (at: [number, number]) => mark.setLngLat(at).addTo(map), nearer = () => Math.max(STREETS, map.getZoom());
  for (const m of marks) { const b = document.createElement("button"); b.type = "button"; b.className = "own-mark"; b.textContent = m.name; b.onclick = (e) => { e.stopPropagation(); m.pick(); }; new Marker({ element: b, anchor: "bottom", offset: [0, -10] }).setLngLat(there(m.at)).addTo(map); }
  let lost = false; map.on("style.load", () => add(map, full(files.heights + "/"))); map.on("error", (e) => { console.warn(`map: ${e.error.message}`); lost = true; came(false); }); map.on("idle", () => { came(!lost); lost = false; });
  // a spot picked from afar is shown from near, so that the road can be chosen, and one that the panel now covers comes out from under it; the second click of a double one has stopped the map on its way to the spot of the first: it goes on
  let at: [number, number]; map.on("click", ({ lngLat, originalEvent }) => { if (originalEvent.detail < 2) { at = [lngLat.lng, lngLat.lat]; put(at); pick(national(...at)); } const far = map.getZoom() < STREETS - 1, under = covered(), point = map.project(at); if (far || point.x < under.left || point.y < under.top + 40) map.easeTo({ center: at, zoom: far ? STREETS : map.getZoom(), padding: free() }); });
  if (spot) { put(there(spot)); map.jumpTo({ center: there(spot), zoom: STREETS, padding: free() }); }
  return { show(to: Place) { put(there(to)); map.flyTo({ center: there(to), zoom: nearer(), padding: free(), maxDuration: 1500 }); }, close: destroy, /** For the page's check. */ map };
}
