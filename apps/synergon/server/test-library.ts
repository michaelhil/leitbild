// For tests only: the real library for the tests of one file, let go when that file's tests are over.
// A test file keeps its library in a variable of the file, and Bun keeps a file's variables until its process ends. One library
// is 0.2 GB of files and as much again read out of them: with a library a file the server suite held 13 to 18 GB, however many
// processes it was spread over, and a short check took the PC's memory reserve from 35 GB to 3.6 GB (28 December 2026).
// Letting go empties the library (every release removed, as housekeeping removes one), so the memory is free whoever still
// holds the emptied library. The product never imports this file.
import { afterAll } from "bun:test";
import { loadEditions as load } from "./room-library.ts";

const loaded: Array<Awaited<ReturnType<typeof load>>> = [];
/** server/room-library.ts loadEditions, remembered for `letGoWhenDone`. */
export async function loadEditions(buildDir: string) { const library = await load(buildDir); loaded.push(library); return library; }
/** Empties every library loaded since the last time. */
export function letGo() { for (const library of loaded.splice(0)) { for (const release of [...library.catalog.releases]) library.remove(release.digest); library.shipped.length = 0; } }
/** Once, at the top of a test file that loads the library: every library the file loaded is emptied after its last test. */
export const letGoWhenDone = () => afterAll(letGo);
