// The Unix programs a release and its check need (ssh, rsync, bash, diff, python3), found on Windows too. There they are those of Git for
// Windows, and commands go through its shell, so that one quoting holds everywhere. Git for Windows has no rsync: that lies in work/tools/rsync
// of the main checkout (rsync.exe with the libraries Git lacks; wiki/50-implementation/deployment.md, "From a Windows PC").
import { spawnSync, type SpawnSyncOptions } from "node:child_process"; import { cpSync, existsSync, readdirSync, symlinkSync } from "node:fs"; import { delimiter, join, resolve } from "node:path";
import { mainCheckout } from "./source.ts";

/** `to` stands for `from` in a test's folder: a link, or on Windows, which lets only an administrator make one, a copy. */
export const standIn = (from: string, to: string) => { if (process.platform === "win32") cpSync(from, to, { recursive: true }); else symlinkSync(from, to); };
export const WINDOWS = process.platform === "win32";
/** Shell quoting for printed, remote and Windows' own commands. */
export const quote = (s: string) => (/^[A-Za-z0-9_./:=@%+-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);
const gitBin = () => { const at = spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim(), bin = at && resolve(at, "../../../usr/bin"); if (!bin || !existsSync(join(bin, "bash.exe"))) throw new Error("Git for Windows is needed: its shell and ssh were not found beside git"); return bin; };
/** Where Windows looks for these programs, first to last; SYNERGON_UNIX_TEST_DIR: a test's stand-ins, before all others. */
const path = () => [process.env.SYNERGON_UNIX_TEST_DIR, gitBin(), join(mainCheckout(), "work", "tools", "rsync"), process.env.PATH].filter(Boolean).join(delimiter);
/** spawnSync of a Unix program; on Windows Git's. */
export function unix(cmd: readonly string[], o: SpawnSyncOptions = {}) {
  if (!WINDOWS) return spawnSync(cmd[0]!, cmd.slice(1), o);
  return spawnSync(join(gitBin(), "bash.exe"), ["-c", cmd.map(quote).join(" ")], { ...o, env: { ...(o.env ?? process.env), PATH: path() } });
}
let python: string | undefined;
/** Python 3. On Windows `python3` may be the Microsoft Store's placeholder, so the first that answers is taken. */
export function python3(): string {
  if (!WINDOWS) return "python3"; if (python) return python;
  const home = join(process.env.LOCALAPPDATA ?? "", "Programs", "Python"), own = existsSync(home) ? readdirSync(home).filter((d) => /^Python3\d+$/.test(d)).sort().reverse().map((d) => join(home, d, "python.exe")) : [];
  return python = [...own, "python3", "python"].find((p) => /^Python 3/.test(spawnSync(p, ["--version"], { encoding: "utf8" }).stdout ?? "")) ?? "python3";
}
