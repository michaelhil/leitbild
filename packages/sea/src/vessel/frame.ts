// Where a vessel is and which way it heads. A place is metres east and north of a frame's origin; a heading, a course and a bearing are degrees
// true, clockwise from north, 0 up to 360; a speed is m/s. Longitude and latitude only for whatever speaks them: a file, a map, a link.
// The sheet is flat, and its sums are those of World's local frame (apps/world/src/core/spatial/local-frame.ts), so that a vessel and everything
// else in a scene agree to the metre: 111,320 m to a degree of latitude, a degree of longitude shorter by the cosine of the origin's latitude.
// On the earth's real shape a degree of latitude at 59° north is 111,395 m and one of longitude 57,475 m against the sheet's 57,334: distances
// on the sheet are up to 0.25 % short, and a place 20 km north or south of the origin lies another 0.5 % out to east or west. Good for a
// fjord, not for a coast.
export interface LonLat { readonly lon: number; readonly lat: number }
export interface At { readonly east: number; readonly north: number }

/** A knot in m/s, and a nautical mile in metres. */
export const KNOT = 1852 / 3600, MILE = 1852;
const RAD = Math.PI / 180, DEGREE = 111_320, across = (lat: number) => Math.max(1, Math.cos(lat * RAD) * DEGREE);

export const toLocal = (origin: LonLat, p: LonLat): At => ({ east: (p.lon - origin.lon) * across(origin.lat), north: (p.lat - origin.lat) * DEGREE });
export const fromLocal = (origin: LonLat, at: At): LonLat => ({ lon: origin.lon + at.east / across(origin.lat), lat: origin.lat + at.north / DEGREE });

/** Any number of degrees as a heading, 0 up to 360. */
export const compass = (degrees: number) => { const h = degrees % 360; return h < 0 ? h + 360 : h; };
/** The shortest turn from one heading to another, degrees: to starboard above nought, to port below, from -180 up to 180. */
export const turnTo = (from: number, to: number) => { const d = compass(to - from); return d > 180 ? d - 360 : d; };
/** The bearing of b from a, and how far it is, m. */
export const bearing = (a: At, b: At) => compass(Math.atan2(b.east - a.east, b.north - a.north) / RAD);
export const range = (a: At, b: At) => Math.hypot(b.east - a.east, b.north - a.north);
/** The place so many metres from another on a heading. */
export const ahead = (at: At, towards: number, metres: number): At => ({ east: at.east + metres * Math.sin(towards * RAD), north: at.north + metres * Math.cos(towards * RAD) });
/** A heading as a page counts it that has x east and y north: radians from east, anticlockwise. And back. */
export const yawOf = (towards: number) => (90 - towards) * RAD, headingOf = (yaw: number) => compass(90 - yaw / RAD);
