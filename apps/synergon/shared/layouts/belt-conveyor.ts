// Where each piece of a belt conveyor stands, for any length, slope, belt width and height of its foot. Settings: J_length (m, from drum to drum),
// J_slope (rad), J_belt_width (m, width of the belt), J_foot_height (m, the belt above the ground at the tail drum), J_cover (above a half: covered),
// J_stone_load (above a half: stone lies on it) and, for a belt that runs empty or fills, J_load_from and J_load_to (m, from where stone first can lie).
// Only a caller who draws a whole plant gives these: `tail` and `head` 0 leave that end out, where two belts are one with a bend; `slide`, 0 to 1: how far the stone has gone on towards the place of the piece before it.
// Along the belt runs s, from the tail drum; n stands square on it, nought where the belt's middle lies; y across. The frame stretches with the belt.
import type { Mat4 } from "../math.ts";
import type { Copies, Layout } from "../copies.ts";

export const layout: Layout = (at, size, ground = () => 0) => {
  const L = at.J_length!, B = at.J_belt_width!, foot = at.J_foot_height!, C = Math.cos(at.J_slope!), S = Math.sin(at.J_slope!), k = B / size("belt.width");
  /** A place on the belt: s along, y across, n up from it, and the stretch along each. `back`: turned about, its x against the way of the belt. */
  const on = (s: number, y: number, n: number, ks = 1, ky = 1, kn = 1, back = false): Mat4 => { const b = back ? -1 : 1; return [C * ks * b, 0, -S * kn, C * s - S * n, 0, ky * b, 0, y, S * ks * b, 0, C * kn, foot + S * s + C * n, 0, 0, 0, 1]; };
  /** Upright on the ground under a place on the belt, as tall as from there up to `n` below the belt. */
  const under = (s: number, y: number, n: number, kx = 1, ky = 1): Mat4[] => { const x = C * s - S * n, low = ground(x), tall = foot + S * s + C * n - low; return tall > .03 ? [[kx, 0, 0, x, 0, ky, 0, y, 0, 0, tall, low, 0, 0, 0, 1]] : []; };
  const row = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i)), both = (f: (y: number) => Mat4) => [f(1), f(-1)];
  const R = size("ends.drum")[0], top = size("frame.top") * k, side = size("frame.side") * k, [deep, clear] = size("frame.depth"), rail = size("frame.rail")[1], has = { tail: at.tail !== 0, head: at.head !== 0 };

  // at a bend the frame, the trough and the rollers go right up to it
  const end = has.tail ? size("ends.length") : 0, stop = has.head ? size("ends.length") : 0;
  // between the two ends: sections of one length, stretched a little so that a whole number of them fits
  const middle = L - end - stop, bay = size("frame.section"), sections = Math.max(1, Math.ceil(middle / bay - 1e-6)), step = middle / sections, from = (i: number) => end + i * step;
  const high = (s: number) => foot + S * s - ground(C * s), low = (s: number) => high(s) < top + deep + clear;
  const rails = row(sections, from).filter((s) => low(s + step / 2)), girders = row(sections, from).filter((s) => !low(s + step / 2));

  // trestles: the head hangs free; the last stands at two thirds, others evenly before it. At the foot one more where it is too high for legs.
  const [single, two, hang, span] = size("trestle.spacing"), last = L > two ? L - hang : L * size("trestle.share"), before = L <= single ? 1 : L <= two ? 2 : Math.ceil(last / span);
  const stands = [...(low(end) ? [] : [end]), ...row(before, (i) => (last * (i + 1)) / before)].filter((s) => !low(s)), splay = size("trestle.splay");
  const legs = [...(low(0) && has.tail ? [size("ends.leg")] : []), ...rails.map((s) => s + step), ...(low(L) && has.head ? [L - size("ends.leg")] : [])];

  const carry = size("rollers.pitch"), sets = Math.ceil(middle / carry[0] - 1e-6), backs = Math.max(1, Math.ceil((L - 2 * carry[2]) / carry[1] - 1e-6)), returns = row(backs + 1, (i) => carry[2] + ((L - 2 * carry[2]) * i) / backs);
  const [enters, leaves, lump] = size("stone.run"), begin = has.tail ? enters : 0, long = L - (has.head ? leaves : 0) - begin, pieces = Math.max(1, Math.round(long / lump)), pitch = long / pieces, slide = at.slide ?? 0, loaded = (at.J_stone_load ?? 1) > .5, first = at.J_load_from ?? 0, past = at.J_load_to ?? Infinity;
  const cord = size("cord.place"), beside = side + cord[0], reach = (at.head === 0 ? L : L - cord[2]) - cord[2];

  // the hood hangs under the head: over low ground it is lower, and right on the ground there is none
  const hood = Math.min(k, (high(L) - size("hood.clear")) / -size("hood.side")[0][1]);

  const out: Copies = {
    C_girder: girders.flatMap((s) => both((y) => on(s, y * side, -top, step / bay))),
    C_cross_members: girders.map((s) => on(s, 0, -top, step / bay, k)),
    C_rails: rails.flatMap((s) => both((y) => on(s, y * side, -top, step / bay))),
    C_legs: legs.flatMap((s) => [side, -side].flatMap((y) => under(s, y, -top - rail))),
    C_trestles: stands.flatMap((s) => { const h = high(s) - top - deep; return under(s, 0, -top - deep, Math.min(splay[1], Math.max(splay[0], h / splay[2])), k); }),
    C_carrying_rollers: row(sets + 1, (i) => on(end + (middle * i) / sets, 0, 0, 1, k, k)),
    C_return_rollers: returns.map((s) => on(s, 0, -2 * R, 1, k)),
    C_roller_guards: returns.filter((s) => s > size("guard.after") && high(s) < size("guard.reach")).map((s) => on(s, 0, -2 * R, 1, k)),
    C_belt: [on(end, 0, 0, middle, k, k)],
    C_belt_ramps: [...(has.tail ? [on(0, 0, 0, 1, k, k)] : []), ...(has.head ? [on(L, 0, 0, 1, k, k, true)] : [])],
    C_belt_turns: [...(has.tail ? [on(0, 0, 0, 1, k)] : []), ...(has.head ? [turned(on(L, 0, -2 * R, 1, k))] : [])],
    C_belt_return: [on(0, 0, -2 * R, L, k)],
    C_stone: loaded ? row(pieces, (i) => i).filter((i) => i * pitch > first - 1e-6 && i * pitch < past - 1e-6).map((i) => on(begin + (i + slide) * pitch, 0, 0, pitch / lump, k, k)) : [],
    C_tail_frame: has.tail ? [on(0, 0, 0, 1, k)] : [], C_tail_drum: has.tail ? [on(0, 0, -R, 1, k)] : [], C_tail_guard: has.tail ? [on(0, 0, -R, 1, k)] : [], C_feed_hopper: has.tail ? [on(0, 0, 0, 1, k, k)] : [], C_hopper_stone: has.tail && loaded && first === 0 ? [on(0, 0, 0, 1, k, k)] : [],
    C_head_frame: has.head ? [on(L, 0, 0, 1, k)] : [], C_head_drum: has.head ? [on(L, 0, -R, 1, k)] : [], C_head_hood: has.head && hood > .5 ? [on(L, 0, 0, 1, k, hood)] : [], C_scraper: has.head ? [on(L, 0, -R, 1, k)] : [], C_drive: has.head ? [on(L, size("drive.beside") * k, -R)] : [],
    C_pull_cord: both((y) => on(cord[2], y * beside, cord[1], reach)),
    C_cord_posts: row(sections + 1, (i) => both((y) => on(from(i), y * beside, cord[1], 1, 1, 1, y < 0))).flat(),
    C_cord_switches: [cord[2], cord[2] + reach].flatMap((s) => both((y) => on(s, y * beside, cord[1], 1, 1, 1, y < 0))),
    C_cover: at.J_cover! > .5 ? row(sections, (i) => on(from(i), 0, 0, step / bay, k, k)) : [],
  };
  return out;
};
/** Half a turn about the axis across, in place: what goes round the tail drum goes round the head drum the other way. */
const turned = (m: Mat4): Mat4 => [-m[0]!, m[1]!, -m[2]!, m[3]!, -m[4]!, m[5]!, -m[6]!, m[7]!, -m[8]!, m[9]!, -m[10]!, m[11]!, 0, 0, 0, 1];
