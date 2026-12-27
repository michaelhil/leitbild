// Scenes that every installation holds under one fixed id, so that a page can lead to them: a component's page to the scene it
// stands in ([carried.synergon] scene). The server writes them at its start (scene-store.ts stand)
// where its library has all their components. Each visitor gets a session of their own, as of any scene.
import { STANDING as STANDS, type AssetPlace, type RoomCatalog, type RoomPerson, type RoomRelease } from "../shared/room.ts";
import { compose } from "@shared/components/place";

export interface StandingScene { id: string; label: string; assets: AssetPlace[]; people?: RoomPerson[] }
export type Put = (id: string, asset: string, label: string, x: number, y: number, z: number, yaw?: number) => void;

/** One unit of LFR-01: its reactor building and the machines in it. Plan: x east and y north from the vessel's axis; the heights are the
 *  building's own floors, the third of which is level with the vessel's lid. How the ring on the lid is laid out: LFR-01's own layout. */
function leadPlantUnit(put: Put, floor: (n: number) => number) {
  const lid = floor(3), radians = Math.PI / 180;
  put("vessel", "lead-pool-vessel", "Reactor vessel", 0, 0, lid, 22.5);
  for (let i = 0; i < 8; i++) {
    const steam = 45 * i, pump = steam + 22.5;
    put(`steam-generator-${i + 1}`, "spiral-tube-steam-generator", `Steam generator ${i + 1}`, 2.3 * Math.cos(steam * radians), 2.3 * Math.sin(steam * radians), lid, steam + 99.74);   // its window looks at the pump before it, its inlet at the core
    put(`lead-pump-${i + 1}`, "lead-coolant-pump", `Lead pump ${i + 1}`, 2.68 * Math.cos(pump * radians), 2.68 * Math.sin(pump * radians), lid, pump);
  }
  put("air-cooling", "vessel-air-cooling", "Air cooling round the vessel", 0, 0, floor(4), 16);   // so that its openings meet the ducts that the building draws
  put("pipes", "outline-lead-reactor-pipes", "Steam, feedwater and relief pipes (paths)", 0, 0, lid);
  put("relief-tank", "lead-relief-system", "Relief tank with its filter", 9.4, -2.2, floor(2));   // its two pipes come from the lid, so it looks that way
  put("gas-cabinets", "outline-cabinet-row", "Argon and gas monitors", 9.4, -3.7, floor(3), 90);
  put("electrics-a-1", "outline-cabinet-row", "Electrical division A, row 1", 9.9, -3.7, floor(5), 90);
  put("electrics-a-2", "outline-cabinet-row", "Electrical division A, row 2", 9.9, -1.6, floor(5), 90);
  put("electrics-b-1", "outline-cabinet-row", "Electrical division B, row 1", 9.9, 6, floor(5), 90);
  put("electrics-b-2", "outline-cabinet-row", "Electrical division B, row 2", 9.9, 8.6, floor(5), 90);
  put("ventilation-cabinets", "outline-cabinet-row", "Ventilation control", 9.9, -3.7, floor(6), 90);
}
/** The control building of LFR-01 with its one control room for six units, in the house's own metres. The room's metres begin in its south-west corner: x across, y
 *  towards the wall of displays. In front three operators with two units each, unit 1 on the left; behind them the operator of the grid and the shared systems, and
 *  the supervisor with a second chair for the shift manager. By the west wall each pair of units has switches that need no computer. A started LFR-01 (one unit, shown as
 *  unit 3) goes on the middle desk, the supervisor's and the first wall display: the layout in server/live-apps.json, by these ids. */
function sixUnitControlRoom(put: Put, floor: (n: number) => number) {
  const batteries = floor(1), control = floor(3), WEST = -7, SOUTH = -6, NORTH = 90, CONSOLE = 0.8;
  const SEATS = [["units-1-2", "Units 1 and 2", 3.9, 7], ["units-3-4", "Units 3 and 4", 6.6, 7], ["units-5-6", "Units 5 and 6", 9.3, 7], ["shared", "Grid and shared systems", 4.65, 3.4], ["supervisor", "Supervisor", 8.55, 3.4]] as const;
  for (const [i, x] of [-1.624, 1.624].entries()) put(`display-${i + 1}`, "plant-wall-display", `Wall display, units ${3 * i + 1} to ${3 * i + 3}`, WEST + 6.6 + x, SOUTH + 14.3, control, NORTH);
  for (const [id, who, x, y] of SEATS) {
    put(`console-${id}`, "low-control-console", `${who}: console`, WEST + x, SOUTH + y + CONSOLE, control, NORTH);
    put(`chair-${id}`, "task-chair", `${who}: chair`, WEST + x, SOUTH + y, control, NORTH);
  }
  put("chair-manager", "task-chair", "Shift manager: chair beside the supervisor", WEST + 10.1, SOUTH + 3.4, control, NORTH);
  for (const [i, y] of [6.3, 7.5, 8.7].entries()) put(`trip-panel-${i + 1}`, "independent-trip-panel", `Switches without a computer, units ${2 * i + 1} and ${2 * i + 2}`, WEST + 0.3, SOUTH + y, control);
  put("manager-desk", "sit-stand-desk", "Shift manager: desk", 5.3, -8.6, control, NORTH); put("manager-desk-chair", "task-chair", "Shift manager: chair", 5.3, -9.4, control, NORTH);
  for (const [i, x] of [-8, -3.5, 1].entries()) put(`display-computers-${i + 1}`, "outline-cabinet-row", `Computers of the displays, row ${i + 1}`, x, 11.8, control);
  for (const [i, x] of [-16, -12, 12, 16].entries()) put(`batteries-${i + 1}`, "outline-cabinet-row", `Batteries, row ${i + 1}`, x, 0, batteries, NORTH);
}
/** A turbine hall of LFR-01 with the machines of three units, in the hall's own metres: x to the east along the hall, y to the north towards the reactors, at which the
 *  shafts point. `first` is the unit in the west. The machines lie round the middle of their unit; heights are the hall's floors. */
const threeUnitHall = (first: number) => (put: Put, floor: (n: number) => number) => {
  const pit = floor(1), ground = floor(2), turbines = floor(3), tanks = floor(4), NORTH = 90, SET = -4, SIDE = 14.2;
  for (const [i, x] of [-36, 0, 36].entries()) {
    const n = first + i, unit = `Unit ${n}: `, id = (what: string) => `${what}-${n}`;
    put(id("turbine-set"), "outline-small-turbine-set", unit + "turbine and generator", x, SET, turbines, NORTH);
    put(id("condenser"), "outline-small-condenser", unit + "condenser", x, SET + 1, pit);
    for (const [j, u] of [-8, 0, 8].entries()) put(id(`feed-pump-${j + 1}`), "outline-small-feed-pump", `${unit}feed pump ${j + 1}`, x + u, SIDE, ground);
    put(id("heater-1"), "outline-small-heater", unit + "high-pressure heaters (two, drawn as one)", x - 5, SIDE, turbines);
    put(id("heater-2"), "live-steam-feedwater-heater", unit + "top heater, heated by live steam", x + 5.4, SIDE, turbines);
    put(id("pipes"), "outline-small-turbine-pipes", unit + "pipes (paths)", x, 0, ground);
    put(id("feed-tank"), "outline-small-tank", unit + "feed tank", x, SIDE, tanks);
  }
};
/** The turbine building of LD-01 and the machines in it, in the building's own metres: x towards the reactor, y to the side of the feed tank. Heights are its floors. */
function turbineHall(put: Put, floor: (n: number) => number) {
  const pit = floor(1), ground = floor(2), heaters = floor(4), machines = floor(5), CYLINDERS = [19.5, 7.5, -4.5];
  put("turbine-set", "outline-turbine-set", "Turbine and generator", 7.5, 0, machines);
  for (const [i, y] of [-12, 12].entries()) put(`reheater-${i + 1}`, "outline-reheater", `Reheater ${i + 1}`, 7.5, y, machines);
  for (const [i, x] of CYLINDERS.entries()) { put(`condenser-${i + 1}`, "outline-condenser", `Condenser ${i + 1}`, x, 0, pit); put(`condensate-pump-${i + 1}`, "outline-condensate-pump", `Condensate pump ${i + 1}`, x, 14, pit); }
  put("feed-tank", "outline-feed-tank", "Feed tank with deaerator", -8.5, 22, floor(6));
  for (const [i, x] of [23.5, 5.5, -12.5].entries()) put(`feed-pump-${i + 1}`, "outline-feed-pump-train", `Main feed pump ${i + 1}`, x, 22, ground);
  for (const [i, x] of [39.5, 32.5].entries()) put(`start-up-pump-${i + 1}`, "outline-start-up-feed-pump", `Start-up feed pump ${i + 1}`, x, -22, ground);
  for (const [i, x] of [32.5, 18.5].entries()) put(`feed-heater-${i + 1}`, "outline-feed-heater", `Feed heater ${i + 3}`, x, 22, heaters);
  put("generator-breaker", "outline-generator-breaker", "Generator breaker", -45.5, 0, heaters);
}
/** The containment of LD-01 and the machines in it: x to the east, y to the north from the middle of the reactor vessel. Its loops lie along x; the west one has the
 *  pressurizer and the passive cooler, which hangs in the water tank. Every place is our own; the floors and most heights are published. */
function containment(put: Put, floor: (n: number) => number) {
  const loops = floor(1), maintenance = floor(2), HOT_PIPE = 0.4, GENERATOR = 1.8, TANK = 0.9;
  put("reactor-vessel", "outline-pwr-vessel", "Reactor vessel", 0, 0, -8.2);
  put("coolant-pipes", "outline-pwr-coolant-pipes", "Coolant pipes", 0, 0, HOT_PIPE);
  for (const [i, s] of [-1, 1].entries()) {
    put(`steam-generator-${i + 1}`, "outline-pwr-steam-generator", `Steam generator ${i + 1}`, 8.5 * s, 0, GENERATOR);
    for (const [j, y] of [-1.7, 1.7].entries()) put(`coolant-pump-${2 * i + j + 1}`, "outline-pwr-coolant-pump", `Coolant pump ${2 * i + j + 1}`, 8.9 * s, y, GENERATOR);
    put(`accumulator-${i + 1}`, "outline-pwr-accumulator", `Accumulator ${i + 1}`, 11, 9.5 * s, loops);
    put(`make-up-tank-${i + 1}`, "outline-pwr-make-up-tank", `Core make-up tank ${i + 1}`, 11, 9.5 * s, maintenance);
  }
  put("pressurizer", "outline-pwr-pressurizer", "Pressurizer", -7, 9, maintenance);
  put("passive-cooler", "outline-pwr-passive-cooler", "Passive cooler", -14.6, 3.2, TANK);
}
/** The auxiliary building of LD-01 with its control room, in the metres of the containment. The control room's own metres begin in its south-west corner: x across, y
 *  towards the wall of displays, which four operators and two supervisors look at from places tested in generator/control-room.test.ts. */
function controlRoom(put: Put, floor: (n: number) => number) {
  const batteries = floor(1), switchgear = floor(2), ground = floor(3), control = floor(4), SOUTH = 19.2, WEST = 12.4, NORTH = 90, EYE = 0.8, SEATS = [[4, 5.4], [6, 5.4], [8, 5.4], [10, 5.4], [7, 1.7], [9, 1.7]] as const;
  for (const [i, x] of [-3.25, 0, 3.25].entries()) put(`display-${i + 1}`, "plant-wall-display", `Wall display ${i + 1}`, WEST + 7 + x, 30.4, control, NORTH);
  for (const [i, [x, eye]] of SEATS.entries()) {
    const who = i < 4 ? `Operator ${i + 1}` : `Supervisor ${i - 3}`;
    put(`console-${i + 1}`, "low-control-console", `${who}: console`, WEST + x, SOUTH + eye + EYE, control, NORTH);
    put(`chair-${i + 1}`, "task-chair", `${who}: chair`, WEST + x, SOUTH + eye, control, NORTH);
  }
  put("safety-panel-1", "safety-panel", "Safety panel 1", 12.85, 26.1, control); put("safety-panel-2", "safety-panel", "Safety panel 2", 25.95, 26.1, control, 180);
  put("trip-panel", "independent-trip-panel", "Independent trip panel", 12.7, 23, control);
  put("manager-desk", "sit-stand-desk", "Shift manager: desk", 21.5, 18.2, control, NORTH); put("manager-chair", "task-chair", "Shift manager: chair", 21.5, 17.4, control, NORTH);
  put("remote-console", "low-control-console", "Remote shutdown: console", 22.8, 21.8, ground, NORTH); put("remote-chair", "task-chair", "Remote shutdown: chair", 22.8, 21, ground, NORTH);
  for (const [i, x] of [-5, 3.95, 12.9, 21.85].entries()) for (const [z, what, name] of [[batteries, "battery", "Batteries"], [switchgear, "switchgear", "Switchgear"]] as const) put(`${what}-${i + 1}`, "outline-cabinet-row", `${name} ${"ABCD"[i]}`, x, 26.7, z);
}
/** The switchyard of LD-01 with its transformers, in the metres of the unit's connection: x from the hall to the yard, y to the left. Two rows of three breakers
 *  join the unit and three lines; the unit and the third line come in on the hall's side, the first two lines leave on the far one. */
export function switchyard(put: Put) {
  put("unit", "unit-connection", "Connection of the unit", 0, 0, 0);
  for (const [i, y] of [-12, 0, 12].entries()) put(`transformer-${i + 1}`, "generator-step-up-transformer", `Main transformer ${i + 1}`, 0, y, 0);
  put("transformer-spare", "generator-step-up-transformer", "Spare main transformer", 0, 24, 0);
  for (const [i, y] of [-25, -37, -49].entries()) put(`auxiliary-${i + 1}`, "unit-auxiliary-transformer", `Unit auxiliary transformer ${"ABC"[i]}`, -3, y, 0);
  for (const [i, y] of [0, -21].entries()) { put(`row-${i + 1}`, "switchyard-row", `Switchyard row ${i + 1}`, 232, y, 0); put(`line-${i + 1}`, "line-end-tower", `Line ${i + 1}`, 408.5, y, 0); }
  put("line-3", "line-end-tower", "Line 3", 55.5, -21, 0, 180);
}
/** A person who stands on the ground beside a house, in its metres, and which way they look: for the size of things. */
interface Someone { id: string; label: string; x: number; y: number; heading: number }
/** What a scene is made of: a house and the things in it, laid out in the house's own metres, or things under the open sky. In a scene of several, each stands somewhere. */
interface Piece { building?: [asset: string, label: string]; people?: readonly Someone[]; place: (put: Put, floor: (n: number) => number) => void; at?: [x: number, y: number, yaw: number] }
const HALL: Piece = { building: ["turbine-building", "Turbine building"], people: [{ id: "at-the-lorry-door", label: "Person at the lorry door", x: -46.8, y: -27.6, heading: 235 }], place: turbineHall }, ISLAND: Piece = { building: ["containment-building", "Containment"], place: containment };
const AUXILIARY: Piece = { building: ["auxiliary-building", "Auxiliary building"], place: controlRoom }, YARD: Piece = { place: switchyard };
/** The station in the containment's metres. The containment comes first: its box reaches into the house round it, and what stands in both belongs to the first. */
const STATION: Piece[] = [ISLAND, AUXILIARY, { ...HALL, at: [10, 89.5, 270] }, { ...YARD, at: [16, 170, 90] }, { place: (put) => put("ground", "outline-station-ground", "Ground", 0, 0, 0) }];
/** The station LFR-01 from the middle of its row of reactors, the sea in the south. One unit, one hall and the control room are furnished; the other houses are the same and stand
 *  empty. The reactor building comes first: the list of floors is that of the first house. */
const bare = () => {};
const LEAD_STATION: Piece[] = [
  { building: ["lead-plant-reactor-building", "Reactor building, unit 3"], place: (put, floor) => leadPlantUnit((id, asset, label, ...at) => put(id, asset, "Unit 3: " + label.charAt(0).toLowerCase() + label.slice(1), ...at), floor), at: [-54, 0, 0] },
  ...[-126, -90, 54, 90, 126].map((x, i): Piece => ({ building: ["lead-plant-reactor-building", `Reactor building, unit ${[1, 2, 4, 5, 6][i]}`], place: bare, at: [x, 0, 0] })),
  { building: ["lead-plant-control-building", "Control building"], place: sixUnitControlRoom, at: [0, -30, 0] },
  { building: ["lead-plant-turbine-hall", "Turbine hall, units 1 to 3"], place: threeUnitHall(1), at: [-90, -38, 0] }, { building: ["lead-plant-turbine-hall", "Turbine hall, units 4 to 6"], place: bare, at: [90, -38, 0] },
  { place: (put) => { put("ground", "outline-lead-station-ground", "Ground", 0, 0, 0); put("switchyard", "outline-small-switchyard", "Switchyard, 132 kV", 100, 110, 0); } },
];
const SCENES: { id: string; label: string; pieces: Piece[] }[] = [
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d01", label: "LFR-01, one unit (all six are alike)", pieces: [{ building: ["lead-plant-reactor-building", "Reactor building"], place: leadPlantUnit }] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d07", label: "LFR-01, control room", pieces: [{ building: ["lead-plant-control-building", "Control building"], place: sixUnitControlRoom }] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d08", label: "LFR-01, turbine hall (both are alike)", pieces: [{ building: ["lead-plant-turbine-hall", "Turbine hall"], place: threeUnitHall(1) }] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d09", label: "LFR-01, the station", pieces: LEAD_STATION },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d02", label: "LD-01, turbine building", pieces: [HALL] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d04", label: "LD-01, containment", pieces: [ISLAND] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d05", label: "LD-01, control room", pieces: [AUXILIARY] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d03", label: "LD-01, switchyard", pieces: [YARD] },
  { id: "1f0c5a52-7c1e-4b7a-9d53-0a6e2b9c4d06", label: "LD-01, the station", pieces: STATION },
];

/** The ids of all of them. */
export const STANDING: readonly string[] = SCENES.map((s) => s.id);
/** Those of them that this library has every component of. */
export function standingScenes(catalog: RoomCatalog): StandingScene[] {
  const newest = (asset: string) => catalog.releases.findLast((r) => r.asset === asset);
  const drawnBy = catalog.releases.findLast((r) => r.seat && r.people && r.roles?.includes("station"));
  return SCENES.flatMap(({ id, label, pieces }) => {
    const assets: AssetPlace[] = [], people: RoomPerson[] = []; let whole = pieces.every((p) => !p.building || newest(p.building[0])), houses = 0;
    if (whole) for (const { building, people: here = [], place, at: [e, n, turn] = [0, 0, 0] } of pieces) {
      const house = building && newest(building[0]);
      const stand = (part: string, release: RoomRelease | undefined, name: string, x: number, y: number, z: number, yaw: number) => {
        if (!release) { whole = false; return; }
        const [px, py] = compose({ pos: [e, n, 0], turn }, { pos: [x, y, 0], turn: 0 }).pos.map((v) => Math.round(v * 1000) / 1000) as [number, number];
        assets.push({ id: part, label: name, release: release.id, x: px, y: py, ...(z ? { z } : {}), yaw: (yaw + turn) % 360, pose: {} } as unknown as AssetPlace);
      };
      if (house) stand(houses++ ? `building-${houses}` : "building", house, building[1], 0, 0, 0, 0);
      // a library without a workstation has nothing to draw a person by: the scene stands without them
      if (drawnBy && catalog.defaultPerson) for (const p of here) {
        const [x, y] = compose({ pos: [e, n, 0], turn }, { pos: [p.x, p.y, 0], turn: 0 }).pos;
        people.push({ id: p.id, label: p.label, stand: { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, heading: (p.heading + turn) % 360, release: drawnBy.id }, state: { ...catalog.defaultPerson({ release: drawnBy.id }), tone: "light", posture: STANDS } });
      }
      place((part, asset, name, x, y, z, yaw = 0) => stand(part, newest(asset), name, x, y, z, yaw), (k) => house!.storeys!.find((s) => s.n === k)!.z);
    }
    return whole ? [{ id, label, assets, ...(people.length ? { people } : {}) }] : [];
  });
}
