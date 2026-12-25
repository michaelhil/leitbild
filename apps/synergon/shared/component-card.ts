// What the component page reads of one component (generator/component-cards.ts writes it at build, one JSON file each).

import type { Job } from "./job.ts";
import type { ManifestWay, ManifestWork } from "./manifest.ts";
import type { Values } from "./simulation.ts";

/** One value, as the library answers it: nothing filled in. `value` absent: asked for, and nobody states it. */
export interface Fact {
  name: string; label: string;
  /** The label was made from the code name: nobody wrote one. */
  coded?: true;
  value?: unknown; unit?: string; range?: number; allowed?: [number, number];
  /** How it is known (packages/components CLASSES), and the sentence that says from where. */
  known?: string; evidence?: string; file?: string;
  /** No value here: each plant states its own. */
  each?: true;
  /** Not a usable value, with the library's reason (contested, out of limits, wrong unit). */
  fault?: string;
}
/** A part: `id` is its path in the address (seal-package/stage-1), `node` its place in the 3-D model. */
/** `from`: where it is seen from at first, in degrees round the model and up. */
export interface CardPart { id: string; parent?: string; node?: string; from?: [number, number]; label: string; about?: string; type?: string; facts: Fact[] }
export interface CardPort { id: string; label: string; kind: string; dir: string; count?: number; node?: string; facts: string[] }
export interface ComponentCard {
  /** `about`: what it does, in a sentence or two. `from`: its heading in the list. `shared`: Leitbild uses it too, and holds the master. */
  id: string; label: string; about?: string; from: string; shared?: true;
  /** The edition whose model shows it (the catalogue's release id), and the model's outer size in metres. `root`: it has no model
   *  of its own and is this node of another's; only that node and what is under it are drawn. */
  release?: string; root?: string; size?: [number, number, number];
  facts: Fact[]; parts: CardPart[]; ports: CardPort[];
  /** The component it carries many of, which is no part of it (a ship's container), with its facts. */
  carries?: { id: string; facts: Fact[] };
  /** How its model is taken apart: one part a step, in this order. */
  ways?: ManifestWay[];
  /** Parts its cut goes round, left whole as a drawing leaves a shaft: nodes. */
  whole?: string[];
  /** What is done on it, through openings or in the open: who can see and reach it is asked on the page. */
  work?: ManifestWork[];
  /** Work that is done on it, step by step. */
  jobs?: Job[];
  /** It can be run on the page: the values its simulation reads, in the units it wants, the facts that are the simulation's own, and the
   *  joints of the model that its readings move: which reading, `times` what is metres or radians, and the node that moves. */
  simulation?: { label: string; values: Values; own: Fact[]; joints?: Record<string, { by: string; times: number; node: string }> };
  /** Where it runs in a whole plant, in another app. */
  runs?: { label: string; href: string }[];
  /** The scene it stands in with what belongs to it, one that every installation holds (scenes/standing.ts). */
  scene?: string;
  /** What it is in Leitbild's plants, the reference plant first, which has no `title`: which of its parts, a remark, and the facts both state, `plant` in the fact's unit, with `why` where they differ. */
  plants?: { title?: string; name?: string; note?: string; values: { fact: string; plant: number; why?: string }[] }[];
  /** Components that have this one as a part, by id. */
  within?: { id: string; label: string; part: string }[];
}
/** `picture`: the file that shows it in the gallery, beside this list. `in`: the machine it is a part of, for one that has no model of its own
 *  and is shown in that machine's: the gallery shows the machine, and this one only to somebody who searches for it. */
export type CardList = { id: string; label: string; from: string; model: boolean; parts: number; picture?: string; in?: string }[];

/** The steps in which a part comes out, counted from 1: its own, or the first and the last of the parts it is made of. Absent: it stays. */
export function comesOut(card: ComponentCard, part: CardPart): { first: number; last: number } | undefined {
  const own = part.node ? (card.ways ?? []).findIndex((w) => w.node === part.node) + 1 : 0; if (own) return { first: own, last: own };
  const of = card.parts.filter((p) => p.parent === part.id).map((p) => comesOut(card, p)).filter((x) => x !== undefined);
  return of.length ? { first: Math.min(...of.map((x) => x.first)), last: Math.max(...of.map((x) => x.last)) } : undefined;
}
