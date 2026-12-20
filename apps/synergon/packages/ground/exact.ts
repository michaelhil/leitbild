// Sine, logarithm and the like from + - * / and the square root alone. JavaScript lets every engine round its own Math.sin or
// Math.log, and they do differ in the last bit; these give the same bits in every browser and on the server, so the same place has
// the same ground everywhere. Good to about 1e-15 over the range a map needs.
const LN2_HI = 6.93147180369123816490e-1, LN2_LO = 1.90821492927058770002e-10;
const QUARTER_HI = 1.57079632673412561417, QUARTER_LO = 6.07710050650619224932e-11;

/** Sum of c[i] * x^i. */
const poly = (c: readonly number[], x: number) => { let s = 0; for (let i = c.length - 1; i >= 0; i--) s = s * x + c[i]!; return s; };
const series = (n: number, of: (i: number) => number) => Array.from({ length: n }, (_, i) => of(i));
const factorial = (n: number) => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
const SIN = series(10, (i) => (i % 2 ? -1 : 1) / factorial(2 * i + 1)), COS = series(11, (i) => (i % 2 ? -1 : 1) / factorial(2 * i));
const EXP = series(18, (i) => 1 / factorial(i)), LOG = series(13, (i) => 2 / (2 * i + 1)), ATAN = series(14, (i) => (i % 2 ? -1 : 1) / (2 * i + 1));

/** Sine and cosine of an angle in radians. */
export const sinCos = (x: number): [number, number] => {
  const k = Math.floor(x / (Math.PI / 2) + .5), r = x - k * QUARTER_HI - k * QUARTER_LO, q = r * r, s = r * poly(SIN, q), c = poly(COS, q);
  return k & 1 ? (k & 2 ? [-c, s] : [c, -s]) : (k & 2 ? [-s, -c] : [s, c]);
};
export const exp = (x: number) => {
  const k = Math.floor(x / Math.LN2 + .5); let v = poly(EXP, x - k * LN2_HI - k * LN2_LO);
  for (let i = k; i > 0; i--) v *= 2; for (let i = k; i < 0; i++) v /= 2;
  return v;
};
export const log = (x: number) => {
  let k = 0; while (x > Math.SQRT2) { x /= 2; k++; } while (x < Math.SQRT1_2) { x *= 2; k--; }
  const s = (x - 1) / (x + 1); return k * LN2_HI + (s * poly(LOG, s * s) + k * LN2_LO);
};
export const atan = (x: number): number => {
  if (x < 0) return -atan(-x); if (x > 1) return Math.PI / 2 - atan(1 / x);
  const a = x / (1 + Math.sqrt(1 + x * x)), b = a / (1 + Math.sqrt(1 + a * a)); return 4 * b * poly(ATAN, b * b);
};
export const asinh = (x: number) => x < 0 ? -log(-x + Math.sqrt(1 + x * x)) : log(x + Math.sqrt(1 + x * x));
export const atanh = (x: number) => log((1 + x) / (1 - x)) / 2;
export const tanh = (x: number) => { const e = exp(2 * x); return (e - 1) / (e + 1); };
/** Hyperbolic sine and cosine. */
export const sinhCosh = (x: number): [number, number] => { const e = exp(x), d = 1 / e; return [(e - d) / 2, (e + d) / 2]; };
