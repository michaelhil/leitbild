// One shared place and the pages joined to it: who sits where, whose levers count, and what each page is told. It knows no sockets: ./serve.ts brings the pages.
import type { Settings } from "../../shared/simulation.ts"; import { STANDS, standing } from "../../shared/simulation.ts";
import { anchorAt, toGrid } from "../ground/anchor.ts"; import { lonLat, mercator } from "../ground/frame.ts"; import { pack, type Frame, type FromPage, type LiesHead, type Outline, type Shown, type ToPage, type Whole } from "./messages.ts"; import { STEPS, type Machine, type Workplace } from "./workplace.ts";

/** A page that is joined. `waits`: bytes on their way to it. */
export interface Page { say(m: ToPage): void; send(b: Uint8Array): void; waits(): number; /** The place is no more. */ end(): void }
/** Seconds without a word from whoever sits there: then the machine brakes and holds still; and then somebody else may have the seat. */ const HOLDS = .5, FREE = 10;
/** Steps between two frames; bytes on their way beyond which a page gets no frames, but the whole place once they have arrived. */ const EVERY = 3, BEHIND = 1e6;
/** Steps made up for at most when the computer was held up. */ const LATE = 12;
interface Seat { key: string; name: string; page?: Page; heard: number; /** The place's own time when it last spoke, s. */ spoke: number }

export class Session {
  private readonly joined = new Map<Page, { behind: boolean }>(); private readonly seats = new Map<string, Seat>(); private readonly told = new Map<string, { seen: number; heights: Int32Array }>(); private due = 0;
  constructor(readonly place: Workplace) {}
  /** How many are there; and whether anybody has ever sat in a machine. */
  get pages() { return this.joined.size; } used = false;
  private get now() { return this.place.steps / STEPS; }
  join(page: Page) { if (!this.told.size) this.frames(); this.joined.set(page, { behind: false }); page.send(this.whole()); }
  end() { for (const p of this.joined.keys()) p.end(); this.joined.clear(); }
  /** The seat is kept for whoever comes back with the same key. */
  leave(page: Page) { this.joined.delete(page); for (const s of this.seats.values()) if (s.page === page) delete s.page; }
  private seat(page: Page) { return [...this.seats].find(([, s]) => s.page === page); }
  private machine(id: string): Machine | undefined { return this.place.machines.find((m) => m.id === id); }
  hear(page: Page, m: FromPage) {
    if ("sit" in m) {
      if (!this.machine(m.sit)) return page.say({ seat: null, why: "There is no such machine here." }); const had = this.seats.get(m.sit);
      if (had && had.key !== m.key && this.now - had.spoke < FREE) return page.say({ seat: null, why: `${had.name} drives it.` });
      const mine = this.seat(page), name = m.name.slice(0, 40) || "Somebody"; if (mine && mine[0] !== m.sit) this.up(mine[0]); if (had?.page && had.page !== page) had.page.say({ seat: null, why: `${name} drives it.` }); this.seats.set(m.sit, { key: m.key, name, page, heard: had?.key === m.key ? had.heard : 0, spoke: this.now }); this.used = true; return page.say({ seat: m.sit });
    }
    const mine = this.seat(page); if (!mine) return; const [id, seat] = mine, { run, tables } = this.machine(id)!; if ("leave" in m) return this.up(id);
    seat.spoke = this.now; if ("levers" in m) { if (m.n > seat.heard) { seat.heard = m.n; run.steer!(m.levers); } return; }
    const known: Record<string, string> = {}; for (const [k, v] of Object.entries(m.set)) if (tables.settings.find((s) => s.id === k)?.options.some((o) => o.id === v)) known[k] = v; run.set(known as Settings);
  }
  private up(id: string) { this.seats.delete(id); this.hold(id); }
  /** The brake, and every other lever at rest: bucket and body stay where they are. */
  private hold(id: string) { this.machine(id)!.run.steer!({ brake: 1 }); }
  /** On by so many seconds of the clock, while somebody is there. Every third step the pages are told. */
  go(seconds: number) {
    if (!this.pages) return; this.due = Math.min(LATE, this.due + seconds * STEPS);
    for (; this.due >= 1 - 1e-9; this.due--) { for (const [id, s] of this.seats) if (!s.page && this.now - s.spoke > FREE) this.up(id); else if (this.now - s.spoke > HOLDS) this.hold(id); this.place.step(); if (this.place.steps % EVERY === 0) this.tell(); }
  }
  private shown({ id, run, tables }: Machine): Shown {
    const is = run.read(), shows: Record<string, number> = {}, seat = this.seats.get(id); for (const r of tables.readings) if (r.joint || tables.controls.some((c) => c.signal === r.id)) { const v = is[r.id]; if (typeof v === "number") shows[r.id] = v; }
    return { at: run.place!(), shows, heard: seat?.heard ?? 0, ...(seat ? { by: seat.name } : {}) };
  }
  /** Told to somebody who only asks. Of the readings those a guest is shown. */
  outline(): Outline {
    const { earth, machines } = this.place, anchor = anchorAt(earth.lon, earth.lat);
    return { machines: Object.fromEntries(machines.map(({ id, label, run, tables }) => { const at = run.place!(), is = run.read(), by = this.seats.get(id)?.name; return [id, { label, at: lonLat(...mercator(...toGrid(anchor, at.x, at.y))), heading: ((90 - at.yaw / Math.PI * 180) % 360 + 360) % 360, readings: tables.readings.flatMap(({ id, label, unit, simple }) => { const value = is[id]; return simple && typeof value === "number" ? [{ id, label, unit, value }] : []; }), ...(by === undefined ? {} : { by }) }]; })) };
  }
  private whole() {
    const { place } = this, rows: Int32Array[] = [], lies = place.lies().map(({ id, field: f, at, on }): LiesHead => { rows.push(this.told.get(id)?.heights ?? f.heights, f.floor ?? new Int32Array(0)); return { id, long: f.long, wide: f.wide, cell: f.cell, step: f.step, at, ...(on ? { on } : {}) }; });
    const head: Whole = { whole: true, step: place.steps, earth: place.earth, standing: place.standing, lies, machines: Object.fromEntries(place.machines.map((m) => [m.id, { ...this.shown(m), asset: m.asset, label: m.label, tables: m.tables }])) }; return pack(head, rows);
  }
  /** What has changed since it was asked last. */
  private frames() {
    const rows: Int32Array[] = [], lies: { id: string; at: Whole["lies"][number]["at"] }[] = []; for (const { id, field: { heights, changed }, at } of this.place.lies()) {
      const was = this.told.get(id); if (!was) { this.told.set(id, { seen: changed, heights: heights.slice() }); continue; } lies.push({ id, at }); const row: number[] = [];
      if (was.seen !== changed) { was.seen = changed; for (let i = 0; i < heights.length; i++) if (heights[i] !== was.heights[i]) row.push(i, was.heights[i] = heights[i]!); } rows.push(Int32Array.from(row));
    }
    const head: Frame = { step: this.place.steps, lies, falls: this.place.falls(), machines: Object.fromEntries(this.place.machines.map((m) => [m.id, this.shown(m)])) }; return pack(head, rows);
  }
  private tell() {
    const frame = this.frames(); let whole: Uint8Array | undefined; for (const [page, p] of this.joined) if (page.waits() > BEHIND) p.behind = true; else if (p.behind) { if (page.waits()) continue; p.behind = false; page.send(whole ??= this.whole()); } else page.send(frame);
    for (const [id, { page }] of this.seats) if (page) { const { run, tables } = this.machine(id)!, is = run.read(), readings: Record<string, number> = {}; for (const r of tables.readings) { const v = is[r.id]; if (typeof v === "number") readings[r.id] = v; } const note = standing(run.notes(), run.time); page.say({ readings, settings: run.settings, ...(note && (note.over === undefined || run.time - note.t < STANDS) ? { note: { text: note.text, ...(note.grave ? { grave: note.grave } : {}) } } : {}) }); }
  }
}
