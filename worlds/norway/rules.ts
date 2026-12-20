// What a Norwegian residential street is made of: shares, sizes and colours. Numbers only; a region is another table like this one.
// White first, then ochre, red, grey, brown stain (paint sales and the paint trade's own account; the shares are my guess). Colours sRGB.
export const REGION = {
  types: {
    // the State Housing Bank's small house after the war: near square, steep, the upper floor half in the roof
    post: { share: (area: number, long: number) => area < 135 && long < 1.45 ? 3 : 0, floors: 1, knee: 1.0, pitch: [36, 42], boards: [1, 2], gap: 2.6, plinth: [.35, .7], small: .35 },
    // the catalogue house of the sixties and seventies: long, low, flat pitch, wide eaves, big panes, often stained
    long: { share: (_: number, long: number) => long > 1.25 ? 2.2 : .5, floors: 1, knee: 0, pitch: [22, 27], boards: [1, 1], gap: 3.0, plinth: [.3, .9], small: .25 },
    // two full floors
    tall: { share: (area: number) => area < 170 ? 1.2 : .6, floors: 2, knee: 0, pitch: [25, 34], boards: [1, 2], gap: 2.7, plinth: [.25, .55], small: .25 },
  },
  walls: [["#d8d4c8", 32], ["#cfcabb", 12], ["#bf9c58", 9], ["#c9b27c", 7], ["#74332a", 12], ["#878886", 9], ["#5c6061", 7], ["#4a3b30", 7], ["#6c7565", 4], ["#8c979b", 4]] as [string, number][],
  /** Large buildings: plastered or clad walls, and their windows by what the map says the building is for: metres from window to window, width, height, and the sill above the floor. */
  blocks: [["#d6d1c4", 26], ["#c6bda8", 14], ["#b8a683", 9], ["#a98e6d", 7], ["#8d5a45", 9], ["#9a9b98", 12], ["#777b7c", 7], ["#b7bcba", 9], ["#a7a08f", 7]] as [string, number][],
  uses: { flats: { gap: 3.0, wide: [2.0, 1.1], tall: 1.35, sill: .85 }, work: { gap: 2.5, wide: [1.5, 1.5], tall: 1.55, sill: .85 }, bands: { gap: 2.6, wide: [2.25, 2.25], tall: 1.4, sill: .95 }, shop: { gap: 4.2, wide: [3.6, 3.6], tall: 2.3, sill: .35 }, old: { gap: 2.6, wide: [1.15, 1.15], tall: 1.6, sill: .85 }, hall: { gap: 5.2, wide: [3.4, 3.4], tall: .85, sill: 0 } },
  trims: "#dcd9d0", roofs: [["#3a3c3e", 5], ["#4d4a48", 3], ["#6e4136", 4], ["#7b5043", 2]] as [string, number][], doors: ["#4b2a20", "#23383f", "#8c887f", "#3d4a3a", "#6b1f1c"],
  borders: [["hedge", 45], ["fence", 20], ["wall", 8], ["open", 27]] as [string, number][],
  road: { minor: 5.5, tertiary: 6.5, secondary: 7, primary: 8, trunk: 9, service: 3.6, track: 2.8, path: 1.8, rail: 3 } as Record<string, number>,
  kerb: { high: .13, wide: .14, lowered: .03 }, footway: 2.5, corner: 5, poles: 32, unknownHeight: 5,
  /** m: a parked car stands only where nothing that stays (walls as drawn, trunks, lamp posts and poles) and no other parked car comes this near
   * its body (./room.ts). Small: two facing rows of a car park lie at least 0.11 apart, and the mirrors reach 0.19 out at their height. */
  parked: { margin: .1 },
  /** m: the farthest the ground and the wheels are eased from a bridge's end or a tunnel's mouth onto the road that leads on (./make.ts deckEnds, meet). */
  ease: 40,
  /** A map tunnel that lies this share of its length or more under building outlines is a road through or under a building (./ways.ts passages). */
  passage: .5,
  cars: ["#8e9192", "#c4c4c0", "#d6d6d1", "#d2d2ce", "#25282b", "#1d1f22", "#4c5054", "#9ba0a3", "#2c4468", "#6b1f1b", "#6f7477", "#3a3d40"],
};

// P4b: the palette of the region (character.ts), set once a place is known
import { PALETTE } from "./character.ts"; import { HERE, REGIONS } from "./house-types.ts";
/** `land` is the region of the house table (houses.toml): walls and roof tiles of every small building come from there. */
export function setRegion(name: string | undefined, land?: string) { const here = land ? REGIONS[land] : undefined; if (land && here) { HERE.region = land; } const p = name ? PALETTE[name] : undefined; if (!p) return; REGION.walls.splice(0, REGION.walls.length, ...p.walls); REGION.roofs.splice(0, REGION.roofs.length, ...p.roofs); REGION.blocks.splice(0, REGION.blocks.length, ...p.blocks); if (here) { REGION.walls.splice(0, REGION.walls.length, ...here.walls); REGION.roofs.splice(0, REGION.roofs.length, ...here.tiles); } }
