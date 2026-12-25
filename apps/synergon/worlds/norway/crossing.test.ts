// The ferry of World's scene "Horten to Moss" against the two harbours of this page: its berths lie where the harbours' berths lie, and its hull, with the drawn ferry's real
// outline, strikes no fender, wall or dolphin at any step of a whole crossing there and back.
import { ahead, begins, compass, figures, gap, giveBack, KNOT, placed, range, routeFaults, routeOf, sailOn, STEP, takeOver, toLocal, turnTo, type At, type LonLat } from "@leitbild/sea";
import { COMMON, read, resolve } from "@shared/components";
import { expect, test } from "bun:test";
import { join } from "node:path";

const HERE = import.meta.dir, ASSETS = join(HERE, "..", "..", "assets"), WORLD = join(HERE, "..", "..", "..", "world", "src", "scenes", "horten-moss-ferry.scene.json");
const records = async (asset: string, file: string) => Bun.TOML.parse(await Bun.file(join(ASSETS, asset, "params", `${file}.toml`)).text()) as Record<string, Record<string, { value: any }>>;
interface Part { readonly is: string; readonly at?: { readonly pos?: readonly number[]; readonly lon?: number; readonly lat?: number; readonly turn?: number; readonly frame?: string } }
const harbour = async (id: string) => await Bun.file(join(HERE, "places", `${id}.json`)).json() as { place: LonLat; parts: Record<string, Part> };

// the ferry of World's scene
const { ferry } = ((await Bun.file(WORLD).json()) as { arranged: { parts: { ferry: { set: { route: { at: [number, number]; knots?: number; berth?: { name: string; out: number; stands: number } }[] } } } } }).arranged.parts;
const shared = read([COMMON]), fact = (name: string, factor = 1) => resolve(shared, "double-ended-car-ferry", name).value as number * factor;
const f = figures({ length: fact("length"), width: fact("width"), displacement: fact("displacement"), "top-speed": fact("top-speed", 1 / 3.6), "service-speed": fact("service-speed", 1 / 3.6), power: fact("power", 1000), "reversal-time": fact("reversal-time"),
  draught: fact("draught"), "thruster-pull": fact("thruster-pull", 1000), "thruster-place": fact("thruster-place") });
const lonLat = ([lon, lat]: readonly [number, number]): LonLat => ({ lon, lat }), O = lonLat(ferry.set.route[0]!.at);
const route = routeOf(O, ferry.set.route, fact("service-speed", 1 / 3.6));
const [HORTEN, MOSS] = [route[0]!, route.at(-1)!];

// its outline from above, as it is drawn: half its breadth from station to station, with the ledges it leans on
const hull = await records("double-ended-car-ferry", "hull"), ledge = hull["ledge"]!["size"]!.value[0] as number, ends = hull["ledge"]!["ends"]!.value[1] as number;
const half = (hull["form"]!["stations"]!.value as number[][]).map((s): readonly [number, number] => [s[0]!, s[4]! + (s[0]! <= ends ? ledge : 0)]), down = [...half].reverse();
const outline = [...down.map(([x, y]) => [x, y] as const), ...half.slice(1).map(([x, y]) => [-x, y] as const), ...down.map(([x, y]) => [-x, -y] as const), ...half.slice(1, -1).map(([x, y]) => [x, -y] as const)];

// what stands in the water at the two berths. A part's frame has x ahead and y to port; `turn` is counted anticlockwise from east.
const quay = await records("ferry-berth", "quay"), wall = await records("guide-wall", "wall"), dolphin = await records("berthing-dolphin", "dolphin");
const box = (at: At, turn: number, [x0, x1]: readonly number[], [y0, y1]: readonly number[]) => placed([[x1!, -y1!], [x1!, -y0!], [x0!, -y0!], [x0!, -y1!]], at, 90 - turn);
/** Where a part's own origin lies: a berth stands in its harbour by the end of the road on it, `span[1]` along it. */
const origin = (place: LonLat, { at }: Part): At => {
  const P = toLocal(O, place), turn = at!.turn ?? 0, stands = at!.pos ? { east: P.east + at!.pos[0]!, north: P.north + at!.pos[1]! } : toLocal(O, { lon: at!.lon!, lat: at!.lat! });
  return at!.frame === "D_road" ? ahead(stands, 90 - turn, -quay["quay"]!["span"]!.value[1]) : stands;
};
const solids = async (id: string) => {
  const { place, parts } = await harbour(id), face = quay["quay"]!["face"]!.value as number, edge = quay["quay"]!["edge"]!.value as number, panels = quay["panel"]!["at"]!.value as number[], wide = quay["panel"]!["wide"]!.value / 2;
  return Object.entries(parts).flatMap(([name, part]): [string, At[]][] => {
    const at = part.at && origin(place, part), turn = part.at?.turn ?? 0;
    if (part.is === "ferry-berth" || part.is === "ferry-berth-right") { const s = part.is === "ferry-berth" ? 1 : -1; return [[name, box(at!, turn, [Math.min(...panels) - wide, Math.max(...panels) + wide], [s * face, s * edge])]]; }
    if (part.is === "guide-wall") return [[name, box(at!, turn, [0, wall["deck"]!["long"]!.value], [wall["deck"]!["across"]!.value[0], FACE.wall])]];
    if (part.is === "berthing-dolphin") return [[name, box(at!, turn, [-4, 4], [-FACE.dolphin, FACE.dolphin])]];
    return [];
  });
};
const FACE = { wall: Object.values(wall).find((s) => s["face"])!["face"]!.value as number, dolphin: Object.values(dolphin).find((s) => s["face"])!["face"]!.value as number };
const [atHorten, atMoss] = [await solids("horten-harbour"), await solids("moss-harbour")];

test("World's ferry lies where this page's ferry lies, but 0.2 m off the fenders, in both harbours", async () => {
  for (const [id, berth, p] of [["horten-harbour", "berth-south", HORTEN], ["moss-harbour", "berth-inner", MOSS]] as const) {
    const { place } = await harbour(id), { parts } = await harbour(`${id}-afloat`), lying = Object.values(parts).filter((part) => part.is === "double-ended-car-ferry").map((part) => origin(place, part)).sort((a, b) => range(a, p) - range(b, p))[0]!;
    const inland = 90 - (await harbour(id)).parts[berth]!.at!.turn!;
    expect(Math.abs(turnTo(compass(inland + 180), p.berth!.out))).toBeLessThan(.05);
    // the fenders are to port of a vessel that heads inland, so the open water is to starboard
    expect(range(p, ahead(lying, inland + 90, .2))).toBeLessThan(.05);
  }
});

test("the ferry's thrusters are drawn where its facts place them", async () => {
  expect((await records("double-ended-car-ferry", "thrusters"))["thruster"]!["at"]!.value).toBe(fact("thruster-place"));
});

test("the route can be sailed, its thrusters bring it in and out, and the hull touches nothing at any step, there and back", () => {
  expect(routeFaults(f, route)).toEqual([]);
  let v = begins(f, route), berths = 0; const near = new Map<string, number>(), said = new Set<string>();
  for (let i = 0; i < 2 * 3600 / STEP && berths < 3; i++) {
    const was = v.does.is; v = sailOn(f, route, v); said.add(v.does.is); if (v.does.is === "lies" && was !== "lies" || i === 0) berths++;
    for (const [from, things] of [[HORTEN, atHorten], [MOSS, atMoss]] as const) if (range(v.m, from) < 800) {
      const now = placed(outline, v.m, v.m.heading); for (const [name, shape] of things) near.set(name, Math.min(near.get(name) ?? Infinity, gap(now, shape)));
    }
  }
  expect(berths).toBe(3); expect([...said].sort()).toEqual(["docks", "lies", "sails", "undocks"]);
  expect(near.size).toBe(atHorten.length + atMoss.length); expect(atMoss.length).toBe(10);
  for (const [name, least] of near) expect({ name, clear: least > .15 }).toEqual({ name, clear: true });
  expect(near.get("berth-inner")!).toBeLessThan(.6); expect(near.get("dolphin-inner")!).toBeLessThan(.6);
});

test("given back by a person up to 150 m beside a berth's line, it touches nothing on its way in, or is refused", () => {
  let v = begins(f, route), comes = 0, least = Infinity;
  for (const [berth, things] of [[MOSS, atMoss], [HORTEN, atHorten]] as const) {
    const { out } = berth.berth!, to = route.indexOf(berth);
    while (!(v.does.is === "sails" && v.at + v.way === to)) v = sailOn(f, route, v);
    for (const off of [600, 750, 900, 1100]) for (const aside of [-150, -80, -40, 40, 80, 150]) for (const askew of [-30, 0, 30]) {
      const at = ahead(ahead(berth, out, off), out + 90, aside), hand = takeOver(v); if (typeof hand === "string") throw new Error(hand);
      const given = giveBack(f, route, { ...hand, m: { ...hand.m, ...at, heading: compass(out + askew + (v.ends === 1 ? 180 : 0)), speed: v.ends * 8 * KNOT, turn: 0 } });
      if (typeof given === "string") continue;
      let w = given; comes++;
      while (w.does.is === "sails" || w.does.is === "docks") { w = sailOn(f, route, w); if (range(w.m, berth) < 250) { const now = placed(outline, w.m, w.m.heading); for (const [, shape] of things) least = Math.min(least, gap(now, shape)); } }
      expect(w.does.is).toBe("lies");
    }
  }
  expect(comes).toBeGreaterThan(40); expect(least).toBeGreaterThan(.05);
}, 30_000);
