// The map to pick a spot on. The map itself (./atlas-map.ts) is loaded when its place in the page comes in sight and goes when that is hidden, so that a page that opens
// on a picture, as in another page's frame, loads none of it, and no visitor's graphics card holds it beside the world.
/** On the national grid, metres east and north. */ export type Place = [east: number, north: number];
/** A place that is marked with its name; whoever presses it has picked it. */ export interface Mark { at: Place; name: string; pick(): void }
/** Addresses: Leitbild's style, and the map's script and its worker beside the page. */ export interface AtlasFiles { style: string; script: string; worker: string }
type Open = typeof import("./atlas-map.ts").open;
export class Atlas {
  private spot?: Place; /** The map while it is in sight. */ on?: ReturnType<Open>;
  /** `panel` lies over the map; `pick` is told the spot somebody has pointed at; `came`, whether what is in sight of the map has come. */
  constructor(private readonly element: HTMLElement, private readonly files: AtlasFiles & { heights: string }, private readonly panel: HTMLElement, private readonly pick: (east: number, north: number) => void, private readonly came: (all: boolean) => void, private readonly marks: readonly Mark[] = []) { new ResizeObserver(() => { if (this.seen) void this.open(); else { this.on?.close(); this.on = undefined; } }).observe(element); }
  private get seen() { return this.element.clientWidth > 0; }
  /** How far the panel covers the map: at the side on a wide page, from above on a narrow one. */
  private readonly covered = () => { const p = this.panel.getBoundingClientRect(); return innerWidth > 700 ? { left: p.right, top: 0 } : { left: 0, top: Math.min(p.bottom, innerHeight * .6) }; };
  private async open() {
    if (this.on) return; try { const { open } = await import(new URL(this.files.script, document.baseURI).href) as { open: Open }; if (this.on || !this.seen) return; this.on = open(this.element, this.files, this.spot, this.covered, (spot) => { this.spot = spot; this.pick(...spot); }, this.came, this.marks); }
    catch (e) { console.warn(`map: ${(e as Error).message}`); this.came(false); }
  }
  /** Shows a spot and marks it. */
  show(east: number, north: number) { this.spot = [east, north]; this.on?.show(this.spot); }
}
