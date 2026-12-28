// A worked place as one file for a program that runs its machines and cannot read this site's files: the scene (what stands where), the ground (the loose
// material, the walls and the hard floor under them), and the values each machine's simulation is run with, exactly as its card carries them (the component's facts,
// what its simulation assumes, and what is measured on its model as it is built now). One file, so that one checksum names everything that decides how the place goes on:
// whoever runs the place holds the checksum, and whoever draws it asks this site for the file of that checksum (tools/place-for-engine.ts writes it, the lab's
// page of a session serves it, worlds/norway/lab/session/serve.ts).
import { createHash } from "node:crypto"; import { workedPlaces } from "./files.ts"; import type { Values } from "../../shared/simulation.ts";
import { ours as loader } from "../../simulations/wheel-loading/table.ts"; import { ours as truck } from "../../simulations/truck-hauling/table.ts";

/** The values of every machine a place can have, by its component. */ const VALUES: Readonly<Record<string, Values>> = { "wheel-loader": loader, "tipper-truck": truck };
/** The places that are worked in, by their ids. */ export const placesWorkedIn = () => Object.keys(workedPlaces(true));
/** A place's file as its text, and the SHA-256 of that text in hex. Nothing where no such place is worked in; it fails where a machine of the place has no simulation here. */
export function placeForEngine(id: string): { text: string; sha256: string } | undefined {
  const place = workedPlaces(true)[id]; if (!place) return undefined; const { scene, ground, hard } = place, values: Record<string, Values> = {};
  for (const { is } of Object.values(scene.parts)) if (is !== "loose-ground") { if (!VALUES[is]) throw new Error(`${id}: no simulation is known here for a ${is}`); values[is] = VALUES[is]!; }
  const file = {
    about: `${scene.label}, for a program that runs its machines: the scene, its ground with the hard floor, and the values of each machine's simulation as its card carries them.`,
    "written by": "apps/synergon/tools/place-for-engine.ts",
    from: [`worlds/norway/places/${place.entry.sets.base}`, `worlds/norway/places/${place.entry.works.ground}`, `worlds/norway/places/${place.entry.works.heights} (hard)`, ...Object.keys(values).map((is) => `the card of ${is}: simulation.values`)],
    credit: ground.credit, scene, ground: { ...ground, hard }, values,
  };
  const text = JSON.stringify(file) + "\n"; return { text, sha256: createHash("sha256").update(text).digest("hex") };
}
