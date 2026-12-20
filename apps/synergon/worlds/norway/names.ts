// From a place's name to the place, by one rule for every name in the country: never a guess by size, distance or fame. If a name means two
// places of equal rank, it says so and names them. The table is made by the same bake as the map data (./bake/names.ts).
export const RANKS = ["city", "town", "village", "suburb", "quarter", "hamlet", "neighbourhood"] as const;
/** A row: the map's number of the place, its rank, metres east and north on the national grid, its municipality's row, its name, its other names. */
export type Row = [id: number, rank: number, east: number, north: number, municipality: number, name: string, ...others: string[]];
export interface Table { counties: string[]; municipalities: { name: string; others: string[]; county: number; /** The row of the place it is run from, or -1: the map seldom says. */ centre: number }[]; places: Row[] }
export interface Place { id: number; kind: typeof RANKS[number]; name: string; east: number; north: number; municipality: string; county: string; /** What to write to mean exactly this place. */ exact: string }
export type Found = { place: Place } | { several: Place[]; more: number } | { none: true; near: string[] };
/** Names as they are compared: no capitals, one space for spaces and hyphens. */
export const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\s\-‐-―]+/g, " ").trim();
const older = (s: string) => s.replace(/aa/g, "å").replace(/ae/g, "æ").replace(/oe/g, "ø");
/** How many letters must change to make one word of the other; stops counting beyond `most`. */
function apart(a: string, b: string, most: number) { if (Math.abs(a.length - b.length) > most) return most + 1; let row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const next = [i]; let least = i; for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); least = Math.min(least, next[j]!); } if (least > most) return most + 1; row = next; } return row[b.length]!; }
export class Names {
  private readonly by = new Map<string, Set<number>>(); private readonly sorted: string[];
  constructor(private readonly t: Table) {
    const put = (name: string, row: number) => { const k = plain(name); if (k) (this.by.get(k) ?? this.by.set(k, new Set()).get(k)!).add(row); };
    t.places.forEach((p, row) => { for (const name of p.slice(5) as string[]) put(name, row); }); for (const m of t.municipalities) if (m.centre >= 0) for (const name of [m.name, ...m.others]) put(name, m.centre);
    this.sorted = [...this.by.keys()].sort();
  }
  private place(row: number): Place { const [id, rank, east, north, m, name] = this.t.places[row]!, town = this.t.municipalities[m], county = this.t.counties[town?.county ?? -1] ?? ""; return { id, kind: RANKS[rank]!, name, east, north, municipality: town?.name ?? "", county, exact: town ? `${name}, ${town.name}` : name }; }
  /** The place a name means. After a comma a municipality or a county may stand: "Nes, Gran". */
  find(asked: string): Found {
    const [name = "", ...rest] = asked.split(",").map(plain), within = rest.filter(Boolean);
    const lies = (row: number) => { const m = this.t.municipalities[this.t.places[row]![4]]; return within.every((w) => m && ([m.name, ...m.others].some((v) => plain(v) === w) || (this.t.counties[m.county] ?? "").split(" - ").some((v) => plain(v) === w))); }, of = (k: string) => [...this.by.get(k) ?? []].filter(lies);
    let rows = of(name); if (!rows.length) rows = of(older(name)); if (!rows.length) rows = this.inside(name).filter(lies); if (!rows.length) { const most = Math.max(1, Math.floor(name.length / 4)); return { none: true, near: name ? this.sorted.map((k) => [apart(name, k, most), k] as const).filter(([d, k]) => d <= most && of(k).length).sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1)).slice(0, 3).map(([, k]) => this.place(this.best(of(k))[0]!).name) : [] }; }
    const top = this.best(rows); return top.length === 1 ? { place: this.place(top[0]!) } : { several: top.slice(0, 5).map((r) => this.place(r)), more: Math.max(0, top.length - 5) };
  }
  /** The places of a municipality of this name, where no place bears it: the same rule of rank then finds its one town, or names its several. */
  private inside(name: string) { const m = new Set(this.t.municipalities.flatMap((m, k) => [m.name, ...m.others].some((v) => plain(v) === name) ? [k] : [])), rows: number[] = []; if (m.size) this.t.places.forEach((p, row) => { if (m.has(p[4])) rows.push(row); }); return rows; }
  private best(rows: number[]) { const top = Math.min(...rows.map((r) => this.t.places[r]![1])); return rows.filter((r) => this.t.places[r]![1] === top).sort((a, b) => this.t.places[a]![0] - this.t.places[b]![0]); }
  /** For a box somebody is typing in: places with a name that begins so, the larger kinds first, then by the alphabet. */
  suggest(begun: string, most = 8): Place[] {
    const k = plain(begun); if (!k) return []; let lo = 0, hi = this.sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (this.sorted[m]! < k) lo = m + 1; else hi = m; }
    const rows = new Map<number, string>(); for (let i = lo; i < this.sorted.length && this.sorted[i]!.startsWith(k); i++) for (const r of this.by.get(this.sorted[i]!)!) if (!rows.has(r)) rows.set(r, this.sorted[i]!);
    return [...rows].sort(([a, x], [b, y]) => this.t.places[a]![1] - this.t.places[b]![1] || Number(x !== k) - Number(y !== k) || (x < y ? -1 : x > y ? 1 : a - b)).slice(0, most).map(([r]) => this.place(r));
  }
}
