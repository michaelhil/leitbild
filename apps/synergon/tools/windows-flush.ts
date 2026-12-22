// Loaded before a built server that a check starts on Windows (tools/dist.ts). A server built before 2026-12-22 waits until a folder is on the disk, which
// Windows refuses (EPERM), and so does not start there; a page release is checked with the live release's own server. Only that refusal is
// passed over, and only in the check: what ships is not touched. To be removed once the live whole release has server/durable.ts of 17f6673da.
import { mock } from "bun:test";
import * as fs from "node:fs";

const all = { ...fs }, flush = fs.fsyncSync, fsyncSync = (fd: number) => { try { flush(fd); } catch (e: any) { if (e.code !== "EPERM") throw e; } };
for (const name of ["fs", "node:fs"]) mock.module(name, () => ({ ...all, fsyncSync }));
