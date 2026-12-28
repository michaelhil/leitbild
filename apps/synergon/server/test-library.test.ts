// The real library in tests (server/test-library.ts): a file that loads it lets it go, and letting go frees it.
import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { letGo, letGoWhenDone, loadEditions } from "./test-library.ts";
letGoWhenDone();

test("every server test that loads the library takes it from test-library.ts and lets it go when its tests are over", () => {
  const wrong = readdirSync(import.meta.dir).filter((f) => f.endsWith(".test.ts")).filter((f) => {
    const text = readFileSync(join(import.meta.dir, f), "utf8");
    return /\bloadEditions\(/.test(text) && !(/import \{[^}]*\bloadEditions\b[^}]*\} from "\.\/test-library\.ts";/.test(text) && /^letGoWhenDone\(\);$/m.test(text));
  });
  expect(wrong).toEqual([]);
});

test("a library that was let go holds no release and no file, whoever still holds it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "synergon-let-go-"));
  try {
    const library = await loadEditions(join(dir, "build"));
    expect(library.catalog.releases.length).toBeGreaterThan(0);
    expect(library.files.size).toBeGreaterThan(0);
    letGo();
    expect(library.catalog.releases).toEqual([]);
    expect(library.files.size).toBe(0);
    expect([...library.onDisk()]).toEqual([]);
    expect(library.shipped).toEqual([]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}, 120_000);
