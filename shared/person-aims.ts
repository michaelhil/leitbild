// Only rig IDs travel in the scene. The rig binding works out the points at the current adjustment.
export type HandAim = { mode: "rest" } | { mode: "point" | "touch"; target: string };
export type FootAim = { mode: "floor" } | { mode: "on"; target: string };
export interface PersonAims {
  look?: string;
  left_hand?: HandAim;
  right_hand?: HandAim;
  left_foot?: FootAim;
  right_foot?: FootAim;
}

export const AIM_LIMBS = ["left_hand", "right_hand", "left_foot", "right_foot"] as const;

/** Every form a hand or a foot aim takes, in one table (REVIEW-D-2 I-A): the commands' schema offers these forms
 *  (shared/room-commands.ts) and the scene's read check accepts them (shared/scene-rules.ts), so that whatever a command
 *  writes reads back. A form's target is "none", "optional" or "required". Which forms suit which person (at a station, in a
 *  chair, standing) the commands decide, each with a plain refusal. */
export const AIM_FORMS = {
  hand: { rest: "optional", armrest: "none", lap: "none", point: "required", touch: "required" },
  foot: { floor: "none", on: "required" },
} as const satisfies Record<"hand" | "foot", Record<string, "none" | "optional" | "required">>;
/** The modes of a limb kind that take no target, and those that take one. */
export function aimModes(kind: keyof typeof AIM_FORMS) {
  const forms = Object.entries(AIM_FORMS[kind]) as [string, "none" | "optional" | "required"][];
  return { bare: forms.filter(([, t]) => t !== "required").map(([m]) => m), aimed: forms.filter(([, t]) => t !== "none").map(([m]) => m) };
}
/** Whether a limb's aim is one of its kind's forms: a mode, and a target exactly when the form allows one, judged by `target`. */
export function aimForm(kind: keyof typeof AIM_FORMS, aim: unknown, target: (t: unknown) => boolean): boolean {
  if (!aim || typeof aim !== "object" || Array.isArray(aim)) return false;
  const a = aim as Record<string, unknown>, forms = AIM_FORMS[kind] as Record<string, "none" | "optional" | "required">;
  if (typeof a.mode !== "string" || !Object.hasOwn(forms, a.mode) || Object.keys(a).some(k => k !== "mode" && k !== "target")) return false;
  const rule = forms[a.mode];
  return a.target === undefined ? rule !== "required" : rule !== "none" && target(a.target);
}
/** Every shape an aim's target takes, in one table (REVIEW-D-3 m-2): the commands' schema offers them all (a look and a
 *  hand's target; a foot's is a member) and the scene's read check accepts each where it is stored. `fields` are the shape's
 *  text fields (none: the target is a text itself); `in` is where it is stored: a person's state at a station holds member
 *  ids of that station, a person in a chair or standing holds targets in the room. */
export const AIM_TARGETS = {
  member: { fields: [], in: "state" },
  ref: { fields: ["part", "member"], in: "aims" },
  person: { fields: ["person"], in: "aims" },
} as const satisfies Record<string, { fields: readonly string[]; in: "state" | "aims" }>;
/** Whether a target is one of the shapes stored in `where`, its texts judged by `text`. */
export function aimTarget(t: unknown, where: "state" | "aims", text: (x: unknown) => boolean): boolean {
  return Object.values(AIM_TARGETS).some(s => s.in === where && (s.fields.length === 0 ? text(t) :
    !!t && typeof t === "object" && !Array.isArray(t) && Object.keys(t).length === s.fields.length &&
    s.fields.every(f => Object.hasOwn(t, f) && text((t as Record<string, unknown>)[f]))));
}

/** What a person looks at and reaches for, as a scene says it, with the pointers every setting has:
 *  { look: { to: "desk-a", view: "S_screen" }, left_hand: { point: { to: "anna" } }, right_hand: { lap: true } }.
 *  "station": who sits at one aims at its parts alone, and the app that draws them names the part only. */
type Table = Record<string, unknown>;
const isTable = (x: unknown): x is Table => !!x && typeof x === "object" && !Array.isArray(x);
export const reachesOf = (aims: Table, station?: string): Table => {
  const to = (t: unknown) => !isTable(t) ? { to: station, view: t } : "part" in t ? { to: t.part, view: t.member } : { to: t.person };
  return Object.fromEntries(Object.entries(aims).map(([k, a]) => { if (k === "look") return [k, to(a)]; const { mode, target } = a as Table; return [k, { [mode as string]: target === undefined ? true : to(target) }]; }));
};
/** And back. What is no such table comes back as it is, for aimsProblem to name. */
export const aimsOf = (reaches: unknown, station?: string): unknown => {
  const at = (r: unknown) => !isTable(r) || !("to" in r) ? r : r.view === undefined ? { person: r.to } : r.to === station ? r.view : { part: r.to, member: r.view };
  return !isTable(reaches) ? reaches : Object.fromEntries(Object.entries(reaches).map(([k, v]) => { if (k === "look" || !isTable(v) || Object.keys(v).length !== 1) return [k, k === "look" ? at(v) : v]; const [mode, t] = Object.entries(v)[0]!; return [k, { mode, ...(t !== true && { target: at(t) }) }]; }));
};
