// The road register's tunnel tubes (NVDB type 67): each a line with the height above the sea at every point, read by ./tunnels.ts.
/** cm: how far from a tube's line a road's point may lie and still take its height */
export const NEAR = 1000;
/** cm: the lowest and highest a road can lie (the deepest tunnel under the sea is planned at about 392 m down, the highest road is under
 * 1,500 m). The register writes -999999 where it has no height, and a few tubes carry heights far outside; such a point is no measurement. */
export const LOWEST = -50_000, HIGHEST = 250_000;
/** Every line of a WKT LINESTRING Z or MULTILINESTRING Z, as east, north, height in whole centimetres; a line is cut where a point's height
 * is no measurement (outside LOWEST to HIGHEST), and what is left of it is kept where two or more points hang together. */
export const lines = (wkt: string) => { if (!/^(MULTI)?LINESTRING Z\b/.test(wkt)) return []; const o: Int32Array[] = [];
  for (const m of wkt.matchAll(/\(([^()]+)\)/g)) { let run: number[] = []; const keep = () => { if (run.length >= 6) o.push(Int32Array.from(run)); run = []; };
    for (const p of m[1]!.split(",")) { const v = p.trim().split(/\s+/).slice(0, 3).map((v) => Math.round(Number(v) * 100)); if (v.length === 3 && v.every(Number.isFinite) && v[2]! >= LOWEST && v[2]! <= HIGHEST) run.push(...v); else keep(); }
    keep(); }
  return o; };
