// The contract probe of `bun run live-apps check`: the framing rule, and the probe against stand-in answers (no network).
import { appPage } from "../shared/room-content.ts";
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { FILE, framing, probe } from "./live-apps.ts";
import { checkLiveApps } from "../server/live-apps.ts";

const SITE = "https://synergon.example", all = checkLiveApps(JSON.parse(readFileSync(FILE, "utf8")), true), app = all.apps[0]!;
const settings = { ...all, apps: [app] };
const csp = (value: string) => new Headers({ "content-security-policy": value });

describe("framing: may this site frame the page?", () => {
  test("named by an exact origin, a port wildcard, a scheme or *", () => {
    expect(framing(csp("default-src 'self'; frame-ancestors 'self' " + SITE), SITE)).toBe("named");
    expect(framing(csp("frame-ancestors 'self' http://127.0.0.1:*"), "http://127.0.0.1:4173")).toBe("named");
    expect(framing(csp("frame-ancestors https:"), SITE)).toBe("named");
    expect(framing(csp("frame-ancestors *"), SITE)).toBe("named");
  });
  test("not named: another origin, 'self' alone, or one of two policies", () => {
    expect(framing(csp("frame-ancestors 'self' https://other.example"), SITE)).toMatch(/does not name/);
    expect(framing(csp("frame-ancestors 'self'"), SITE)).toMatch(/does not name/);
    expect(framing(csp("frame-ancestors " + SITE + ", frame-ancestors 'none'"), SITE)).toMatch(/does not name/);
  });
  test("without frame-ancestors: X-Frame-Options forbids, nothing at all is open; frame-ancestors overrides X-Frame-Options", () => {
    expect(framing(new Headers({ "x-frame-options": "DENY" }), SITE)).toBe("X-Frame-Options: DENY");
    expect(framing(new Headers({ "content-security-policy": "default-src 'self'" }), SITE)).toBe("open");
    expect(framing(new Headers({ "content-security-policy": "frame-ancestors " + SITE, "x-frame-options": "DENY" }), SITE)).toBe("named");
  });
});

describe("probe: the framing header of each app", () => {
  const answers = (pageHeaders: Record<string, string>) => async () => new Response("<html>", { headers: pageHeaders });
  test("passes when the page names the site", async () => {
    const lines = await probe(settings, SITE, answers({ "content-security-policy": "frame-ancestors 'self' " + SITE }));
    expect(lines.filter(l => !l.ok)).toEqual([]);
    expect(lines.length).toBe(1);
  });
  test("fails on an app page that does not name the site", async () => {
    const lines = await probe(settings, SITE, answers({}));
    expect(lines[0]).toMatchObject({ ok: false }); expect(lines[0]!.detail).toMatch(/no frame-ancestors/);
  });
  test("a site that is down is a failed line, not a crash", async () => {
    const lines = await probe(settings, SITE, async () => { throw new Error("connection refused"); });
    expect(lines.every(l => !l.ok && l.detail === "connection refused")).toBe(true);
  });
  test("an item's page fills the session, the scene id and the view", () => {
    const item = { id: "yard", label: "Yard", page: "/?room={session}&scene={scene}&view={view}", views: [{ id: "map", label: "Map" }] }, keyed = { id: "yards", label: "Yards", origin: "https://yards.example.org", items: [item] }, s = "scene-00000000-0000-4000-8000-000000000000";
    const page = appPage(keyed, item, item.views[0]!.id, s);
    expect(page.ok && page.href).toBe(keyed.origin + item.page.replace("{session}", s).replace("{scene}", item.id).replace("{view}", item.views[0]!.id));
  });
});
