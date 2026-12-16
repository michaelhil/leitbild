// Machines exchange pinned project snapshots. Live scene IDs and undo histories stay local.
// The hierarchy is Workspace -> Project -> Scene.
import type { RoomCatalog } from "./room.ts";
import type { SceneDoc } from "./scene.ts";
import type { Written } from "./scene-form.ts";
/** A project's folder on the disk (its project.json). */
export const PROJECT_FORMAT = "synergon-project/2" as const;
/** A package: scenes and named versions in the one form of every program, as they are stored (shared/scene-form.ts Written), the
 *  saved runs, and one dependency per release they name. A package of another format is refused. */
export const PACKAGE_FORMAT = "synergon-project/3" as const;
export const PROJECT_BODY_BYTES = 128 * 1024 * 1024;
export type ReleaseMode = "link" | "embed";
export type ReleaseFiles = Record<string, string>;
export interface ProjectTransfer {
  describe(pin: string): { redistributable: boolean };
  pack(pin: string): ReleaseFiles;
  /** Verify every byte and build an isolated resolver. commit publishes prepared entries without I/O, with the release
   *  records that came with them (server/room-releases.ts addEmbedded), and names the records it skipped. */
  prepare(entries: { pin: string; files: ReleaseFiles; release?: unknown }[]): { catalog: RoomCatalog; commit(): { pin: string; why: string }[] };
}
/** A named version: its scene of parts under the scene's portable id, `version` the source revision it was saved at. */
export interface NamedVersion {
  id: string;
  name: string;
  scene: SceneDoc;
}
export interface ProjectSnapshot {
  id: string;
  name: string;
  markdown: string;
  /** Each scene of parts under its portable id, `version` its source revision. */
  scenes: SceneDoc[];
  versions: NamedVersion[];
  assessment?: unknown;
}
/** One edition that a scene, a named version or a saved run uses: the exporting installation's build of it and that build's
 *  release digest. A linked one needs a build of the edition on the receiving installation; an embedded one carries its
 *  build's files and its release record (whose digest is `digest` and whose build is `pin`). */
export type ProjectDependency = { pin: string; digest: string; mode: "link" } | { pin: string; digest: string; mode: "embed"; files: ReleaseFiles; release: unknown };
/** A project as a package carries it. */
export interface PackedProject extends Omit<ProjectSnapshot, "scenes" | "versions"> {
  scenes: Written[];
  versions: ({ id: string; name: string } & Written)[];
}
export interface ProjectPackage {
  format: typeof PACKAGE_FORMAT;
  project: PackedProject;
  dependencies: ProjectDependency[];
}
export interface ProjectSummary {
  id: string;
  name: string;
  folder: string;
  /** The workspace that holds the project. */
  workspace: string;
}
/** A scene in a project. `id` opens it at /workspaces/{id} and /api/scenes/{id}; `portable` is the ID that named
 *  versions and exported packages use, kept when a project moves to another installation. */
export interface ProjectScene { id: string; portable: string; name: string; revision: number }
export interface ProjectDetail extends ProjectSummary {
  markdown: string;
  scenes: ProjectScene[];
  versions: { id: string; scene: string; name: string; revision: number }[];
  dependencies: { pin: string; redistributable: boolean }[];
}

export interface WorkspaceSummary { id: string; name: string }
/** One read that feeds the Workspace -> Project -> Scene menus. */
export interface WorkspaceTree extends WorkspaceSummary {
  projects: { id: string; name: string; scenes: { id: string; name: string }[] }[];
}
/** Where a scene sits in the hierarchy. */
export interface SceneLocation { workspace: WorkspaceSummary; project: { id: string; name: string } }
