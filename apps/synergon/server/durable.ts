// Files that must still be whole after a power cut: their bytes are on the disk before the name that makes them count is.
import { closeSync, fsyncSync, mkdirSync, openSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** Waits until a file's bytes, or a folder's list of names, are on the disk. Windows does this only for a file open for writing, and
 *  for no folder: there a folder's names are left to the file system, which writes its own changes in order (NTFS). */
export function sync(path: string) {
  const windows = process.platform === "win32"; if (windows && statSync(path).isDirectory()) return;
  const fd = openSync(path, windows ? "r+" : "r");
  try { fsyncSync(fd); } finally { closeSync(fd); }
}
/** Writes the files of a new folder (names relative to it) and returns when all of them are on the disk. Written first and
 *  synced after: most of the bytes are then already on their way, so that an edition of some hundred files takes little longer. */
export function writeFolder(dir: string, files: Iterable<[string, Uint8Array]>) {
  const written: string[] = [], folders = new Set([dir]);
  mkdirSync(dir, { recursive: true });
  for (const [name, bytes] of files) {
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    for (let d = dirname(path); d !== dir && !folders.has(d); d = dirname(d)) folders.add(d);
    writeFileSync(path, bytes); written.push(path);
  }
  for (const path of written) sync(path);
  for (const path of folders) sync(path);
}
