// Longitude/latitude to UTM metres (ETRS89 ~ WGS84), Krueger series, good to millimetres inside a zone.
export const toUtm = (lon: number, lat: number, zone = 33): [number, number] => {
  const a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), A = a / (1 + n) * (1 + n ** 2 / 4 + n ** 4 / 64)
  const al = [n / 2 - 2 * n ** 2 / 3 + 5 * n ** 3 / 16, 13 * n ** 2 / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240]
  const p = lat * Math.PI / 180, l = (lon - (zone * 6 - 183)) * Math.PI / 180, e = 2 * Math.sqrt(n) / (1 + n)
  const t = Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p)))
  const xi = Math.atan2(t, Math.cos(l)), eta = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t))
  let x = eta, y = xi
  al.forEach((v, i) => { const k = 2 * (i + 1); x += v * Math.cos(k * xi) * Math.sinh(k * eta); y += v * Math.sin(k * xi) * Math.cosh(k * eta) })
  return [500000 + 0.9996 * A * x, 0.9996 * A * y]
}
