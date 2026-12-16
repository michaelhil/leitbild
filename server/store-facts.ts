// The data folders (DESIGN-v6 section 9). A release keeps its store in <data>/<STORE>, named for what it holds: scenes in the
// one form of every program (shared/scene-form.ts), read with the library of today. A store whose files change their kind
// gets a new name, and a release that brings it makes it once from the one before (server/convert-store.ts), so that the
// release before finds its own folder as it left it when a failed deploy goes back to it.
//   scene-1: the releases from step 5 to the lock's end, scenes as their room document or in the form, with a lock of builds
//   scene-2: this release, the form alone; made from scene-1 at its first start. scene-1 is never written, and goes with the
//            converter in the release after.

/** The store of this release, and the one it is made from: literal names, never computed. */
export const STORE = "scene-2", PREVIOUS = "scene-1";
