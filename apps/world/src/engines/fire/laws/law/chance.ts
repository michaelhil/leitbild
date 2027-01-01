// Chance that is the same every time for the same seed and the same question, whatever else happened before it: each draw is a hash of
// the seed and the draw's own keys (which fire, which number), never a shared stream, so one fire's numbers never shift another's.
// The pattern, and these lines, are the street engine's (packages/street/src/chance.ts); the law imports nothing, so it has its own copy.

function mix(h: number): number {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0
}
/** A seed of any text to 32 bits (FNV-1a, then mixed). */
export function seedOf(text: string): number {
  let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return mix(h)
}
/** A number in [0, 1) for the seed and these keys. */
export function draw(seed: number, ...keys: number[]): number {
  let h = seed; for (const k of keys) h = mix(h ^ Math.imul(k + 0x9e3779b9 | 0, 0x27d4eb2f)); return h / 4294967296
}
