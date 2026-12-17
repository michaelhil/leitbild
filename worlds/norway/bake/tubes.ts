// The road register's tunnel tubes (NVDB type 67): each a line with the height above the sea at every point, read by ./tunnels.ts.
/** cm: how far from a tube's line a road's point may lie and still take its height */
export const NEAR = 1000;
/** Every line of a WKT LINESTRING Z or MULTILINESTRING Z, as east, north, height in whole centimetres. */
export const lines = (wkt: string) => { if (!/^(MULTI)?LINESTRING Z\b/.test(wkt)) return []; return [...wkt.matchAll(/\(([^()]+)\)/g)].map((m) => Int32Array.from(m[1]!.split(",").flatMap((p) => p.trim().split(/\s+/).slice(0, 3).map((v) => Math.round(Number(v) * 100))))).filter((l) => l.length >= 6 && l.every(Number.isFinite)); };
