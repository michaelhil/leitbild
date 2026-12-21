// A check's read of a scene, as the page reads it (viewer/src/room-app.ts): the scene as its Read (`GET /api/scenes/<id>`) or `…/state` gives it (arranged and
// told) and its view (shared/scene-reader.ts), each edition drawn by the build the served catalogue (`/api/catalog`) has of it.
import type { RoomRelease } from "../shared/room.ts";
import type { Written } from "../shared/scene-reader.ts";
import { viewScene } from "../shared/scene-reader.ts";
import { catalogBuilds, type SceneView } from "../shared/scene-view.ts";

/** The catalogue beside a scene's address: the scene's Read (`…/api/scenes/<id>`) or `…/state` → `…/api/catalog`. */
export const catalogUrl = (stateUrl: string) => stateUrl.replace(/scenes\/[^/]+(\/state)?(\?.*)?$/, "catalog");
export async function releasesAt(url: string): Promise<RoomRelease[]> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return ((await r.json()) as { releases: RoomRelease[] }).releases;
}
/** The view of a scene as `/state` gives it, its builds those of `releases`. */
export const viewOf = ({ arranged, told }: Written, releases: readonly RoomRelease[]): SceneView =>
  viewScene(arranged, told, catalogBuilds(releases));
/** The scene at `stateUrl` (`…/api/scenes/<id>`, or its `/state`) and its view; `releases` when already fetched (else the catalogue beside it). */
export async function readScene(stateUrl: string, releases?: readonly RoomRelease[]): Promise<{ saved: Written; view: SceneView }> {
  const r = await fetch(stateUrl); if (!r.ok) throw new Error(`${stateUrl}: ${r.status}`);
  const saved = (await r.json()) as Written;
  return { saved, view: viewOf(saved, releases ?? await releasesAt(catalogUrl(stateUrl))) };
}
