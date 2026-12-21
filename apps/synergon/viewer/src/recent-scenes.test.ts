// bun test viewer/src — the browser's list of scenes: by scene, newest first, each with its last session.
import { expect, test } from "bun:test";
import { forgetScene, recentLink, recentScenes, rememberScene } from "./recent-scenes.ts";

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m }; };
const A = "5b0f2a7e-3c1d-4e8f-9a6b-1c2d3e4f5a6b", B = "1f2e3d4c-5b6a-4978-8a6b-5c4d3e2f1a0b";

test("one entry per scene, newest first, with the session it last showed", () => {
  const s = memory();
  expect(recentScenes(s)).toEqual([]);
  rememberScene({ scene: A, session: "s1", label: "Control room" }, s);
  rememberScene({ scene: B, session: "s2", label: "Office" }, s);
  rememberScene({ scene: A, session: "s3", label: "Control room" }, s);
  expect(recentScenes(s)).toEqual([{ scene: A, session: "s3", label: "Control room" }, { scene: B, session: "s2", label: "Office" }]);
  // the edit link shows the scene itself: no session
  rememberScene({ scene: B, label: "Office, larger" }, s);
  expect(recentScenes(s)[0]).toEqual({ scene: B, label: "Office, larger" });
  forgetScene(B, s);
  expect(recentScenes(s).map(r => r.scene)).toEqual([A]);
});

test("at most twelve, and a list it cannot read is empty", () => {
  const s = memory();
  for (let i = 0; i < 15; i++) rememberScene({ scene: "scene-" + i, label: "Scene " + i }, s);
  expect(recentScenes(s).length).toBe(12);
  expect(recentScenes(s)[0]!.scene).toBe("scene-14");
  s.setItem("synergon.recentScenes", "{not json");
  expect(recentScenes(s)).toEqual([]);
  s.setItem("synergon.recentScenes", JSON.stringify([{ scene: A, label: "Fine" }, { scene: 3 }, "x"]));
  expect(recentScenes(s)).toEqual([{ scene: A, label: "Fine" }]);
});

test("an entry opens its last session, or the scene link", () => {
  expect(recentLink({ scene: A, session: B })).toBe("/?scene=" + A + "&session=" + B);
  expect(recentLink({ scene: A })).toBe("/?scene=" + A);
});
