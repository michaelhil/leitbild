// How fast the picture fills after a go: how much of the land in it looks as it does once everything stands, picture by picture (Speed Index and
// the like of web pages, but over the land alone: a sky drawn early must not count). Plain arithmetic that needs no browser (./fill.test.ts);
// `lab.fill()` (./lab.ts) takes the small pictures.
/** The small pictures the page is judged by: so many dots wide, as tall as the view's shape asks, compared in blocks of 8 by 8. */
export const WIDE = 160, BLOCK = 8;
/** A picture of the page, `t` ms after the go, in grey. */
export interface Seen { t: number; grey: Uint8Array }
/** The grey of a picture's dots (red, green, blue, alpha). */
export const greyOf = (d: ArrayLike<number>) => Uint8Array.from({ length: d.length / 4 }, (_, k) => .299 * d[k * 4]! + .587 * d[k * 4 + 1]! + .114 * d[k * 4 + 2]!);
/** Which dots are sky, in a picture drawn without its sky on pure magenta. */
export const skyOf = (d: ArrayLike<number>) => Uint8Array.from({ length: d.length / 4 }, (_, k) => Number(d[k * 4]! > 150 && d[k * 4 + 1]! < 90 && d[k * 4 + 2]! > 150));
/** The blocks with land in at least three quarters of their dots: the index of each one's first dot. */
export function landBlocks(sky: Uint8Array, w: number) { const h = Math.floor(sky.length / w), out: number[] = []; for (let y = 0; y + BLOCK <= h; y += BLOCK) for (let x = 0; x + BLOCK <= w; x += BLOCK) { let n = 0; for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) n += sky[(y + j) * w + x + i]!; if (n <= BLOCK * BLOCK / 4) out.push(y * w + x); } return out; }
/** How alike two pictures are over those blocks, 0 to 1: the mean of the blocks' structural similarity (SSIM), less than nothing taken as nothing. */
export function alike(a: Uint8Array, b: Uint8Array, blocks: number[], w: number) {
  const N = BLOCK * BLOCK, C1 = (.01 * 255) ** 2, C2 = (.03 * 255) ** 2; let sum = 0;
  for (const at of blocks) { let ma = 0, mb = 0, aa = 0, bb = 0, ab = 0; for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) { const p = a[at + j * w + i]!, q = b[at + j * w + i]!; ma += p; mb += q; aa += p * p; bb += q * q; ab += p * q; } ma /= N; mb /= N; const va = aa / N - ma * ma, vb = bb / N - mb * mb, c = ab / N - ma * mb; sum += Math.max(0, (2 * ma * mb + C1) * (2 * c + C2) / ((ma * ma + mb * mb + C1) * (va + vb + C2))); }
  return blocks.length ? sum / blocks.length : 1;
}
const sec = (ms: number) => Math.round(ms) / 1000;
/** The figures of a go, seconds: when anything was drawn first; from when on the land looks at least half, and at least nine tenths, as it does in
 *  `last`; and `index`, the seconds spent looking at what was still missing (nothing drawn counts whole, half of it there counts half). */
export function fillOf(seen: Seen[], last: Uint8Array, sky: Uint8Array, w: number) {
  const blocks = landBlocks(sky, w), c = seen.map((s) => ({ t: s.t, v: alike(s.grey, last, blocks, w) })); if (!c.length) throw new Error("nothing was drawn");
  const from = (v: number) => { const k = c.findLastIndex((s) => s.v < v); return k + 1 < c.length ? sec(c[k + 1]!.t) : null; };
  let index = c[0]!.t; for (let k = 1; k < c.length; k++) index += (1 - c[k - 1]!.v) * (c[k]!.t - c[k - 1]!.t);
  return { first: sec(c[0]!.t), half: from(.5), ninety: from(.9), index: sec(index), land: Math.round(blocks.length * BLOCK * BLOCK / sky.length * 100) / 100, pictures: c.length, curve: c.map((s) => [sec(s.t), Math.round(s.v * 100) / 100] as const) };
}
export type Fill = ReturnType<typeof fillOf>;
