// The page's switches: every number of the page somebody may want to try another value of, in one object. Each says of itself its default
// (what the released page uses), its range, one line of what it does, and whether a change shows at once or only in a world built again.
// The code reads `settings.<name>` where it uses the value, at the moment it uses it; a builder gets the page's values with its start (./builder.ts).
// Only the drive lab (./lab) changes them; the released page never does, and so behaves as with the constants these replaced.

/** `now`: read while the page runs, a change shows in the next picture (or, for a way of getting about, from its next start). `rebuild`: read when the world is made. */
export type Shows = "now" | "rebuild";
export interface Setting { value: number | boolean; min?: number; max?: number; /** Whole numbers only. */ whole?: boolean; what: string; shows: Shows }

export const SETTINGS = {
  // the builders and what they fetch
  builders: { value: 4, min: 1, max: 8, whole: true, what: "The most builders (workers) beside the page; fewer where the computer has few cores (three with 8 to 11, two with fewer). Started when the page opens: a change shows after lab.rebuild(), also before the first go.", shows: "rebuild" },
  firstBuilders: { value: 2, min: 1, max: 8, whole: true, what: "How many of them make squares before the first picture after a go (with four or more builders all do, as the computer has cores to spare): more would take cores from the page and from the square the visitor stands in, and the picture would come later.", shows: "now" },
  heightLevel: { value: 15, min: 10, max: 16, whole: true, what: "The finest level of height tiles asked for; each level halves the cell, 15 is about a metre. Outside the release the address may set it (?level=).", shows: "rebuild" },
  heightTiles: { value: 48, min: 4, max: 128, whole: true, what: "Height tiles each builder keeps between squares, about 1 MB each; 48 hold about two squares' worth.", shows: "rebuild" },
  keepMost: { value: 2, min: 0, max: 50, what: "Gigabytes of finished scenery the visitor's browser keeps for the next time (./store.ts); a place is about a third of one. Over it the squares made longest ago go. Nothing is kept by the lab's page this way.", shows: "rebuild" },
  // which squares are wanted
  reach: { value: 1000, min: 250, max: 4000, what: "Metres: squares nearer than this to the visitor, or to where they will be, are built.", shows: "now" },
  slack: { value: 100, min: 0, max: 1000, what: "Metres beyond the reach before a square is let go, so that standing on the line changes nothing.", shows: "now" },
  firstReach: { value: 150, min: 50, max: 4000, what: "Metres: the hands are given after a go once what is in view nearer than this stands, coarse or fine; the rest of the reach comes after it, nearest first.", shows: "now" },
  coarseFirst: { value: 40, min: 0, max: 4000, what: "Metres: before the hands are given, a piece in view farther off than this and within firstReach is made coarse first and finer after that; every other piece at once as it stays.", shows: "now" },
  horizon: { value: 35000, min: 0, max: 45000, what: "Metres out to which the far land lies round the visitor (./far.ts); 0: none.", shows: "rebuild" },
  ahead: { value: 5, min: 0, max: 30, what: "Seconds ahead the visitor's way is looked at: what is asked for now must stand when they come.", shows: "now" },
  // the detail of the pieces of 125 m
  fullAsk: { value: 110, min: 20, max: 1000, what: "Metres: a piece nearer than this is asked for in full detail (keep it below fullDrop).", shows: "now" },
  fullDrop: { value: 135, min: 20, max: 1200, what: "Metres: a piece in full detail further than this goes back to the middle detail.", shows: "now" },
  gardenAsk: { value: 330, min: 50, max: 3000, what: "Metres: a piece nearer than this is asked for in the middle detail (gardens, houses; keep it below gardenDrop).", shows: "now" },
  gardenDrop: { value: 370, min: 50, max: 3500, what: "Metres: a piece in the middle detail further than this goes back to the far detail.", shows: "now" },
  fade: { value: 600, min: 0, max: 5000, what: "Milliseconds a piece fades over the one before.", shows: "rebuild" },
  // the picture
  far: { value: 40000, min: 1000, max: 60000, what: "Metres: nothing further than this is drawn.", shows: "now" },
  fog: { value: .00044, min: 0, max: .005, what: "Thickness of the haze (exponential fog density per metre).", shows: "now" },
  exposure: { value: .64, min: .1, max: 3, what: "Brightness of the whole picture (tone mapping exposure).", shows: "now" },
  sun: { value: 5, min: 0, max: 20, what: "Strength of the sunlight.", shows: "now" },
  skyLight: { value: 1.3, min: 0, max: 10, what: "Strength of the light from sky and ground (hemisphere light).", shows: "now" },
  skyShine: { value: .22, min: 0, max: 3, what: "Strength of the sky's light reflected by every surface (environment).", shows: "now" },
  shadowMap: { value: 4096, min: 512, max: 8192, whole: true, what: "Dots along each side of the sun's shadow map: finer shadows near the eye, more graphics memory.", shows: "rebuild" },
  antialias: { value: true, what: "Smooth edges in the picture.", shows: "rebuild" },
  // the ways of getting about
  walkSpeed: { value: 1.7, min: .1, max: 20, what: "Walking speed, m/s.", shows: "now" },
  runSpeed: { value: 4.2, min: .1, max: 40, what: "Running speed (Shift held), m/s.", shows: "now" },
  walkFov: { value: 55, min: 20, max: 120, what: "Degrees seen from top to bottom on foot.", shows: "now" },
  flySpeed: { value: 14, min: 1, max: 500, what: "Flying speed, m/s.", shows: "now" },
  flyFast: { value: 55, min: 1, max: 1000, what: "Flying speed with Shift held, m/s.", shows: "now" },
  flyHeight: { value: 90, min: 3, max: 600, what: "Metres above the ground a flight begins at.", shows: "now" },
  flyFov: { value: 50, min: 20, max: 120, what: "Degrees seen from top to bottom in the air.", shows: "now" },
  driveFov: { value: 60, min: 20, max: 120, what: "Degrees seen from top to bottom in the vehicle.", shows: "now" },
  behind: { value: 11, min: 3, max: 60, what: "Metres the view from behind the vehicle (V) stands back.", shows: "now" },
} as const satisfies Record<string, Setting>;

export type Name = keyof typeof SETTINGS;
export type Values = { -readonly [K in Name]: (typeof SETTINGS)[K]["value"] extends boolean ? boolean : number };
/** Every setting at its default. */
export const defaults = (): Values => Object.fromEntries(Object.entries(SETTINGS).map(([k, s]) => [k, s.value])) as Values;
/** The values the page runs with now: read them where they are used. */
export const settings: Values = defaults();

/** Sets one setting, after checking the name, the kind and the range; says what it was and when the change shows. */
export function change(name: string, value: unknown): { name: Name; value: number | boolean; was: number | boolean; shows: Shows } {
  if (!Object.hasOwn(SETTINGS, name)) throw new Error(`no setting "${name}"; the settings are ${Object.keys(SETTINGS).join(", ")}`);
  const s: Setting = SETTINGS[name as Name], was = settings[name as Name];
  if (typeof s.value === "boolean") { if (typeof value !== "boolean") throw new Error(`${name} is true or false`); }
  else {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`${name} is a number`);
    if (s.whole && !Number.isInteger(value)) throw new Error(`${name} is a whole number`);
    if (value < s.min! || value > s.max!) throw new Error(`${name} lies from ${s.min} to ${s.max}`);
  }
  (settings as Record<string, number | boolean>)[name] = value; return { name: name as Name, value, was, shows: s.shows };
}
/** Takes every value given, each checked as `change` checks it (a builder takes the page's values so). */
export function adopt(values: Partial<Record<string, unknown>>) { for (const [k, v] of Object.entries(values)) change(k, v); }
