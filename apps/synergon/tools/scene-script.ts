// Scene scripts: a TOML file of command steps run, in order, into a new scene that starts as the empty room
// (scenes/README.md). The scene is sent first, then every step is a command with its edit token.
import { emptyRoom } from "../server/room-model.ts";
import { ask, type Fetch } from "../server/scene-requests.ts";
export interface Step { id: string; args?: Record<string, unknown> }
export interface Script { name?: string; step?: Step[] }
export class ScriptRefusal extends Error {}
/** TOML has no null: the string "null" stands for it anywhere in a step's args (removing an opening, a tray, a value). */
export const nulls = (v: unknown): unknown => v === "null" ? null : Array.isArray(v) ? v.map(nulls) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, nulls(x)])) : v;
const answer = async (r: Response) => {
  const data = await r.json() as any;
  if (!r.ok || data.ok === false) throw new Error(JSON.stringify(data.error ?? data));
  return data;
};

/** Make a new scene on `base`, send the empty room to it and run the steps in it. */
export async function runScript(script: Script, fetch: Fetch, base: string) {
  const steps = script.step ?? [], name = script.name ?? "Scene script";
  if (!steps.length) throw new ScriptRefusal("The script has no [[step]] tables.");
  const { scene, editToken } = await answer(await ask(fetch, base, "POST", "/api/scenes", {}));
  const token = { "Edit-Token": editToken };
  let { version } = await answer(await ask(fetch, base, "PUT", "/api/scenes/" + scene, emptyRoom(scene, name), token)) as { version: number };
  for (const [i, step] of steps.entries()) {
    try {
      const receipt = await answer(await ask(fetch, base, "POST", "/api/scenes/" + scene + "/command", { id: step.id, args: nulls(step.args ?? {}), expectedVersion: version }, token));
      version = receipt.version ?? version;
    } catch (e) {
      throw new ScriptRefusal("Step " + (i + 1) + " (" + step.id + ") refused: " + (e instanceof Error ? e.message : String(e)) + " (scene " + scene + " keeps steps 1 to " + i + ")");
    }
  }
  return { scene, view: "/?scene=" + scene, edit: "/?scene=" + scene + "#edit=" + editToken, steps: steps.length, version };
}
