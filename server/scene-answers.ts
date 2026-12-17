// What Synergon answers when a scene is checked (shared/components/src/scene.ts, faults): which components there are, what
// each offers, and the words Synergon adds to them. What a component offers is written in its component.toml; a build's
// joints come from its model.
import { copyFileSync, cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { joined, offer, type Answers, type Names, type Offer, type Offered, type Release } from "../shared/components/src/index.ts";
import { COMMON } from "../shared/components/src/reader.ts";
import { drawn, whole } from "../shared/scene-rules.ts";
import type { RoomCatalog } from "../shared/room.ts";
import { plain } from "../shared/scene.ts";

/** The words Synergon adds to every component with a model: its lamp, what its screens show, and its edition. */
const ADDED = { light: { holds: "table" }, shows: { holds: "table", by: "view" } } as const;

/** Puts the components without a model (room, wall, person \u2026) and the units they are read in beside a bundled server, in
 *  `server`, its folder: a bundle reads them from its own folder (shared/components/src/reader.ts, COMMON), and every scene is
 *  read with them (scene-today.ts). */
export function placeCommon(server: string): void {
  cpSync(COMMON, join(server, "common"), { recursive: true });
  copyFileSync(join(dirname(COMMON), "units.toml"), join(server, "units.toml"));
}

/** What a release's own type offers: its frozen frames and ports (component library step 4's release record). */
export function releaseOffer(r: Release): Offer {
  const types = plain(r.component) && Array.isArray(r.component.types) ? r.component.types : [];
  const own = types.find((t: unknown) => plain(t) && t.id === r.type), more = plain(own) && plain(own.more) ? own.more : {};
  return offer({ frames: plain(more.frames) ? more.frames : {}, ports: plain(more.ports) ? more.ports : {} });
}

const KINDS = ["type", "property", "frame", "port"] as const;
/** What the library answers: every component as this installation has it (what it ships, then what a project brought), all
 *  its editions together. */
export function answers({ releases, editions }: Pick<RoomCatalog, "releases" | "editions">): Answers {
  const of = (is: string) => releases.filter((r) => r.asset === is), known = new Map<string, Record<string, Offered> | undefined>();
  const shipped = (is: string) => of(is).flatMap((r) => editions.of(r.id) ?? []);
  const settings = (is: string) => {
    if (known.has(is)) return known.get(is);
    const own = of(is); let all = own.length ? undefined : drawn(is);
    if (own.length) {
      // a joint locked because its range is only assumed can still be set, on purpose (pose.set, allowAssumed)
      const joints: Record<string, Offered> = {};
      for (const r of own) for (const j of r.joints) if (!j.locked || j.assumed) joints[j.id] = { ...(j.label && { label: j.label }), ...(j.type === "ball" ? { count: 3, each: (j.neutral as number[]).map((n) => [n + j.lower, n + j.upper] as const) } : { allowed: [j.lower, j.upper] }) };
      const { settings, findings } = joined({ [is]: joints, Synergon: { ...ADDED, edition: { values: own.map((r) => r.version) } } });
      if (findings.length) throw new Error(findings.map((f) => f.text).join("; "));
      all = settings;
    }
    known.set(is, all); return all;
  };
  return {
    settings, whole, offer: (is) => { const r = shipped(is)[0]; return r ? releaseOffer(r) : !of(is).length && settings(is) ? { frames: {}, ports: {} } : undefined; },
    views: (is) => { const own = of(is); return own.length ? own.flatMap((r) => r.members.map((m) => m.id)) : undefined; },
    names: (is) => {
      // asked by an earlier name: the release whose type was called so (RoomEditions.current)
      const now = shipped(is), all = now.length ? now : [editions.current(is + "@1") ?? []].flat(); if (!all.length) return undefined;
      return Object.fromEntries(KINDS.map((k) => { const t: Record<string, string[]> = {}; for (const r of all) for (const [n, was] of Object.entries(r.names[k])) t[n] = [...new Set([...t[n] ?? [], ...was])]; return [k, t]; })) as Names;
    },
    tells: () => [], condition: (name) => name === "light" ? undefined : "nothing in Synergon knows this condition", rules: () => "Synergon has no plugins yet",
  };
}
