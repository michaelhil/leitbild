// What the component page reads of one component (generator/component-cards.ts writes it at build, one JSON file each).

/** One value, as the library answers it: nothing filled in. `value` absent: asked for, and nobody states it. */
export interface Fact {
  name: string; label: string;
  /** The label was made from the code name: nobody wrote one. */
  coded?: true;
  value?: unknown; unit?: string; range?: number; allowed?: [number, number];
  /** How it is known (shared/components CLASSES), and the sentence that says from where. */
  known?: string; evidence?: string; file?: string;
  /** Not a usable value, with the library's reason (contested, out of limits, wrong unit). */
  fault?: string;
}
/** A part: `id` is its path in the address (seal-package/stage-1), `node` its place in the 3-D model. */
export interface CardPart { id: string; parent?: string; node?: string; label: string; about?: string; type?: string; facts: Fact[] }
export interface CardPort { id: string; label: string; kind: string; dir: string; count?: number; node?: string; facts: string[] }
export interface ComponentCard {
  /** `about`: what it does, in a sentence or two. */
  id: string; label: string; about?: string; from: string;
  /** The edition whose model shows it (the catalogue's release id), and the model's outer size in metres. `root`: it has no model
   *  of its own and is this node of another's; only that node and what is under it are drawn. */
  release?: string; root?: string; size?: [number, number, number];
  facts: Fact[]; parts: CardPart[]; ports: CardPort[];
  /** Components that have this one as a part, by id. */
  within?: { id: string; label: string; part: string }[];
}
export type CardList = { id: string; label: string; from: string; model: boolean; parts: number }[];
