// Machines exchange project snapshots; each reads them with its own library. Live scene IDs and undo histories stay local.
// The hierarchy is Workspace -> Project -> Scene.
import type { Written } from "./scene-reader.ts";
/** A project's folder on the disk (its project.json). */
export const PROJECT_FORMAT = "synergon-project/2" as const;
/** A package: scenes and named versions in the one form of every program, as they are stored (shared/scene-reader.ts Written),
 *  and the saved runs. It carries no components: the receiving installation reads it with its own library, as it reads a
 *  stored scene. A package of another format is refused; /3 (to 17 December 2026) could carry what its scenes' earlier
 *  releases had left beside them, which nothing reads any more. */
export const PACKAGE_FORMAT = "synergon-project/4" as const;
export const PROJECT_BODY_BYTES = 128 * 1024 * 1024;
/** Whether a build's files may be served to everybody (the public release ships only such builds). */
export interface ProjectTransfer {
  describe(pin: string): { redistributable: boolean };
}
/** A named version: its scene as it is stored, its arrangement's id the scene's portable id, its told version the source
 *  revision it was saved at. */
export interface NamedVersion {
  id: string;
  name: string;
  scene: Written;
}
export interface ProjectSnapshot {
  id: string;
  name: string;
  markdown: string;
  /** Each scene as it is stored, its arrangement's id its portable id, its told version its source revision. */
  scenes: Written[];
  versions: NamedVersion[];
  assessment?: unknown;
}
/** A project as a package carries it. */
export interface PackedProject extends Omit<ProjectSnapshot, "scenes" | "versions"> {
  scenes: Written[];
  versions: ({ id: string; name: string } & Written)[];
}
export interface ProjectPackage {
  format: typeof PACKAGE_FORMAT;
  project: PackedProject;
}
/** What an import's library did not have, a line each (server/scene-today.ts): of a scene, or of one of its named versions. */
export interface ImportLost { scene: string; version?: string; what: string[] }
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
}

export interface WorkspaceSummary { id: string; name: string }
/** One read that feeds the Workspace -> Project -> Scene menus. */
export interface WorkspaceTree extends WorkspaceSummary {
  projects: { id: string; name: string; scenes: { id: string; name: string }[] }[];
}
/** Where a scene sits in the hierarchy. */
export interface SceneLocation { workspace: WorkspaceSummary; project: { id: string; name: string } }
