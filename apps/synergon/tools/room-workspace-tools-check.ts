// Exercise the actual local viewer, its two renderers, the My scenes menu, the homepage's Open demo and a missing scene,
// with temporary data.
import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Browser, type Page } from "./render.ts";
import { serveRoom } from "./room-serve.ts";
import { readScene } from "./scene-read.ts";

const temp = mkdtempSync(join(tmpdir(), "synergon-room-tools-"));
const service = await serveRoom({ port: 0, dataDir: temp, example: "small" }),
  site = service.url.origin;
const browser = await Browser.launch();
async function wait(page: Page, test: string) {
  for (let n = 0; n < 250; n++) {
    if (await page.evaluate(test)) return;
    await Bun.sleep(80);
  }
  throw new Error(
    "Failed waiting for " +
      test +
      "; " +
      (await page.evaluate("document.body.innerText.slice(-600)")) +
      "; " +
      page.errors.join(" | "),
  );
}
const click = (p: Page, label: string) => p.evaluate(`document.querySelector('[aria-label="${label}"]').click()`);
const key = (p: Page, key: string, code: number) =>
  p.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code: key, windowsVirtualKeyCode: code }).then(() =>
    p.call("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code }));
/** A picture the room saved, whole: its name is there before its content is, and a PNG ends with its last chunk (as in room-live-content-check.ts). */
async function savedPicture(is: (f: string) => boolean) {
  for (let n = 0; n < 200; n++) {
    for (const f of readdirSync(temp).filter(is)) {
      const png = readFileSync(join(temp, f));
      if (png.subarray(-8, -4).toString("latin1") === "IEND") return png;
    }
    await Bun.sleep(100);
  }
  throw new Error("The room saved no whole picture");
}
const sessionOf = async (scene: string) => (await (await fetch(site + "/api/scenes/" + scene + "/sessions", { method: "POST",
  headers: { "content-type": "application/json", "x-synergon": "1" }, body: "{}" })).json()) as { session: string; view: string };
try {
  // a session of the site's Examples scene, at its session link
  const { examples } = (await (await fetch(site + "/api/health")).json()) as { examples: string };
  const { session: ws, view: path } = await sessionOf(examples);
  const page = await browser.page(site + path);
  await page.viewport(1280, 880);
  await wait(page, "document.querySelector('.rw-toolbar')");
  // The panel head: the My scenes menu, its trigger the scene's name and version; this scene is marked in its list, which
  // ends with Copy scene link.
  assert.match(await page.evaluate("document.querySelector('nav[aria-label=\"My scenes\"] .hy-scenes .hy-label').textContent"), /^Control room · version \d+$/);
  await page.evaluate("document.querySelector('.hy-scenes summary').focus()");
  await key(page, "ArrowDown", 40);
  await wait(page, "document.querySelector('.hy-scenes').open && document.activeElement?.closest('.hy-scenes .hy-list')");
  assert.equal(await page.evaluate("document.activeElement.getAttribute('aria-current')"), "page");
  assert.equal(await page.evaluate("document.activeElement.getAttribute('href')"), path);
  assert.equal(await page.evaluate("[...document.querySelectorAll('.hy-scenes .hy-action')].map(b=>b.textContent).join('|')"), "Copy scene link");
  await key(page, "Escape", 27);
  await wait(page, "!document.querySelector('.hy-scenes').open && document.activeElement===document.querySelector('.hy-scenes summary')");
  assert(!(await page.evaluate("document.body.innerText")).match(/Open a workspace|Room workspaces|Untitled room|Full room|\bWorkspace\b|\bProject\b/));
  // A link without a view opens in 3D; the floor plan is one click away.
  await wait(page, "document.querySelector('.rv-stage').dataset.view==='3d' && document.querySelector('.rm-mode-toggle').dataset.mode==='3d'");
  await click(page, "3D view");   // the 2D/3D toggle, pressed in 3D
  await wait(page, "document.querySelector('.rv-stage').dataset.view==='plan'");
  await page.call("Page.setDownloadBehavior", { behavior: "allow", downloadPath: temp });
  await page.evaluate(
    `Object.defineProperty(navigator.clipboard,'writeText',{value:async text=>{window.__copied=text;}})`,
  );
  // Copy scene link copies the scene link, which gives whoever opens it a session of their own
  await page.evaluate("document.querySelector('.hy-scenes summary').click()");
  await page.evaluate("document.querySelector('.hy-scenes .hy-action').click()");
  await wait(page, `window.__copied===${JSON.stringify(site + "/?scene=" + examples)}`);
  await page.evaluate("document.querySelector('.hy-scenes summary').click()");
  assert(await page.evaluate(`document.querySelector('.rw-pop').hidden`));
  await click(page, "Settings");
  assert(await page.evaluate(`document.querySelector('.rw-pop').textContent.includes('Agent access')`));
  assert(await page.evaluate(`document.querySelector('.rw-pop').textContent.includes('Scene MCP endpoint') && document.querySelector('.rw-pop input[readonly]').value.endsWith('/api/scenes/${ws}/mcp')`));
  await page.evaluate(
    `[...document.querySelectorAll('.rw-check')].find(e=>e.textContent==='Floor grid').querySelector('input').click()`,
  );
  assert(await page.evaluate(`document.querySelector('.rv-stage').classList.contains('rv-no-grid')`));
  const placements = await page.evaluate(
    `[...document.querySelectorAll('.rw-toolbar button')].map(b=>b.getBoundingClientRect().x)`,
  );
  assert(placements.at(-1) > placements[0]);
  await click(page, "Close settings");
  await wait(page, "document.querySelector('.rv-object .rv-part')");
  await click(page, "Save picture");
  await wait(page, `document.body.textContent.includes('Room picture saved.')`);
  assert.equal((await savedPicture((f) => f.endsWith(".png"))).readUInt32BE(0), 0x89504e47);
  await click(page, "Trace");
  await wait(page, `document.querySelector('.rw-content')?.textContent.includes('No recorded edits')`);
  await click(page, "Close activity");
  async function sharedView() {
    await page.evaluate("window.__copied=''");
    await click(page, "Copy view link");
    await wait(page, "window.__copied?.includes('#view=')");
    const url = await page.evaluate("window.__copied");
    return { url, state: JSON.parse(new URLSearchParams(new URL(url).hash.slice(1)).get("view")!) };
  }
  async function focus(name: string, id: string) {
    await click(page, "View scope");
    await wait(page, `document.querySelector('[aria-label="Focus on ${name}"]')`);
    await click(page, "Focus on " + name);
    await wait(
      page,
      `document.querySelector('.rv-stage').dataset.focusedAsset==='${id}' && document.querySelector('.rv-stage').dataset.view==='3d' && !!document.querySelector('[aria-label="Fit asset to view"]')`,
    );
  }
  const api = site + "/api/scenes/" + ws + "/command";
  const command = async (id: string, args: object) =>
    (await (
      await fetch(api, {
        method: "POST",
        headers: { "content-type": "application/json", "x-synergon": "1" },
        body: JSON.stringify({ id, args }),
      })
    ).json()) as any;
  const roomPlan = (await sharedView()).state;
  await focus("Freestanding display", "display-a");
  await wait(page, "document.querySelector('.rv-orbit')?.dataset.objects==='display-a'");
  await click(page, "Settings");
  assert(!(await page.evaluate("document.querySelector('.rw-content').innerText")).includes("Floor grid"));
  const labels = await page.evaluate(
    `(()=>{const box=[...document.querySelectorAll('.rw-check')].find(e=>e.textContent==='Object labels').querySelector('input');if(!box.checked)box.click();return box.checked;})()`,
  );
  assert(labels);
  await click(page, "Close settings");
  assert(await page.evaluate(`document.querySelector('[aria-label="Operator’s eye"]').disabled`));
  const isolated = await sharedView();
  assert.equal(isolated.state.focused, "display-a");
  assert(isolated.state.labels);
  const original = await command("state", {});
  assert.equal(original.version, 0, "Local focus and sharing must preserve the scene revision");
  await click(page, "Save picture");
  assert.equal((await savedPicture((f) => f === "Freestanding-display.png")).readUInt32BE(0), 0x89504e47);
  const object = original.result.placed.assets.find((i: { id: string }) => i.id === "display-a");
  const moved = await command("parts.move", { part: object.id, x: object.x - 2 });
  assert(moved.ok);
  await wait(page, `document.querySelector('.rm-version').textContent.includes('${moved.version}')`);
  const tracked = (await sharedView()).state;
  assert(Math.abs(tracked.orbit.target[0] - isolated.state.orbit.target[0] + 2) < 1e-8);
  const undo = await command("undo", {});
  assert(undo.ok);
  await wait(page, `document.querySelector('.rm-version').textContent.includes('${undo.version}')`);
  const focusedPage = await browser.page(isolated.url);
  await wait(
    focusedPage,
    "document.querySelector('.rv-stage')?.dataset.focusedAsset==='display-a' && document.querySelector('.rv-orbit')?.dataset.objects==='display-a'",
  );
  await click(page, "Return to whole scene");
  await wait(
    page,
    "document.querySelector('.rv-stage').dataset.view==='plan' && !document.querySelector('.rv-stage').dataset.focusedAsset",
  );
  assert.deepEqual((await sharedView()).state.plan, roomPlan.plan);
  await click(page, "Views");
  await page.evaluate(`[...document.querySelectorAll('.rw-choice')].find(b=>b.textContent.includes('Front')).click()`);
  await wait(
    page,
    "document.querySelector('.rv-stage').dataset.view==='3d' && !!document.querySelector('.rv-orbit canvas')",
  );
  const roomOrbit = (await sharedView()).state;
  await focus("Station A", "station-a");
  await wait(page, "document.querySelector('.rv-stage').dataset.seatedHost==='station-a'");
  assert(!(await page.evaluate(`document.querySelector('[aria-label="Operator’s eye"]').disabled`)));
  const assetOrbit = (await sharedView()).state;
  assert(assetOrbit.orbit.halfWidth < roomOrbit.orbit.halfWidth);
  await click(page, "Return to whole scene");
  await wait(
    page,
    "!document.querySelector('.rv-stage').dataset.focusedAsset && document.querySelector('.rv-stage').dataset.view==='3d'",
  );
  const resumed = (await sharedView()).state;
  for (const key of ["position", "target"])
    for (const [n, value] of roomOrbit.orbit[key].entries())
      assert(Math.abs(resumed.orbit[key][n] - Number(value)) < 1e-9, "Restored room " + key);
  for (const key of ["halfWidth", "halfHeight", "zoom"]) assert.equal(resumed.orbit[key], roomOrbit.orbit[key]);
  assert.equal(resumed.selected, roomOrbit.selected);
  await click(page, "Operator’s eye");
  await wait(page, `document.querySelector('.rv-orbit').dataset.camera==='operator'`);
  await click(page, "Copy view link");
  await wait(page, `window.__copied?.includes('#view=')`);
  const copied = await page.evaluate("window.__copied");
  const shared = new URL(copied),
    camera = JSON.parse(new URLSearchParams(shared.hash.slice(1)).get("view")!);
  assert(camera.eye);
  assert.equal(camera.mode, "3d");
  const restored = await browser.page(copied);
  await wait(restored, `document.querySelector('.rv-orbit')?.dataset.camera==='operator'`);
  const before = await command("state", {});
  await click(page, "Reset all");
  await page.evaluate(`document.querySelector('dialog button[type="submit"]').click()`);
  await wait(page, `!document.querySelector('dialog')`);
  const after = await command("state", {});
  assert(
    after.version > before.version,
    JSON.stringify({
      before: before.version,
      after: after.version,
      initial: before.result?.placed.assets.map((i: any) => i.pose),
      error: after.error,
      text: await page.evaluate("document.body.innerText.slice(-300)"),
    }),
  );
  assert.equal(after.result.placed.assets.length, before.result.placed.assets.length);
  assert((await command("undo", {})).ok);
  assert((await command("parts.remove", { part: "display-a" })).ok);
  await wait(
    focusedPage,
    "!document.querySelector('.rv-stage')?.dataset.focusedAsset && document.querySelector('.rv-stage')?.dataset.view==='3d'",
  );
  assert((await command("undo", {})).ok);
  // The cabling view (per browser, not a scene edit): off by default, its equipment hidden in plan, 3D and the object
  // list; the switch shows the equipment and the cables from layer.list in both views; #layers=cabling opens with it on.
  {
    // the scene's own cabling when it has some (the furnished scenes do), else one floor box and its cords
    const releases = ((await (await fetch(site + "/api/catalog")).json()) as any).releases as any[];
    let listed = await command("layer.list", {}), added = false;
    if (!listed.result.connections.length) {
      const floorBox = releases.find((r) => r.layer === "cabling" && r.asset === "floor-box");
      assert(floorBox, "The library offers the cabling layer's floor box");
      assert((await command("parts.add", { part: "check-box", label: "Check floor box", release: floorBox.id, x: 2.65, y: 2.4, yaw: 0 })).ok);
      const connected = await command("layer.connect", { from: "station-a", to: "check-box" });
      assert(connected.ok && connected.result.connected.length >= 1, JSON.stringify(connected.error ?? connected.result));
      listed = await command("layer.list", {}); added = true;
    }
    const scene0 = (await command("state", {})).result.placed;
    const equipment = scene0.assets.filter((i: any) => releases.find((r) => r.id === i.release)?.layer === "cabling");
    assert(equipment.length, "The scene has cabling equipment");
    const box = equipment[0], systems = [...new Set(listed.result.connections.map((c: any) => c.system))].sort();
    const cab = await browser.page(site + path);
    await cab.viewport(1280, 880);
    const state = "__synergonView.cabling()", button = "document.querySelector('.rw-cabling')";
    await wait(cab, `${button} && window.__synergonView && ${state}.orbit && document.querySelector('.rv-orbit')?.dataset.objects?.split(' ').length>=5`);
    assert.equal(await cab.evaluate(`${button}.getAttribute('aria-pressed')`), "false");
    assert.equal(await cab.evaluate(`${button}.title`), "Show the cabling (power, data, video)");
    assert(await cab.evaluate(`document.querySelector('.rv-cabling-legend').hidden`));
    const off = await cab.evaluate(state);
    assert.deepEqual([off.layers, off.orbit.shown, off.equipment.orbit], [[], false, []], JSON.stringify(off));
    assert(!(await cab.evaluate("document.querySelector('.rm-object-list').textContent")).includes(box.label), "Hidden equipment is listed");
    // Whatever says something at the drawing's lower edge leaves the view tools and one another free, at any width of the window
    // and the panel: the progress card, the lasting error line and the notice, alone and together (set by hand, in one task).
    for (const [width, panel] of [[360, 0], [480, 0], [701, 302], [800, 302], [1001, 302], [1001, 460], [1100, 302], [1280, 302], [1280, 460], [1440, 460], [1920, 302]] as const) {
      await cab.viewport(width, 800);
      assert.deepEqual(await cab.evaluate(`(() => {
        const shell = document.querySelector('.rm-shell'), was = shell.style.getPropertyValue('--rm-panel-width'), wrong = [];
        if (${panel}) shell.style.setProperty('--rm-panel-width', '${panel}px');
        const card = document.querySelector('.rv-progress'), line = document.querySelector('.rv-status'), notice = document.querySelector('.rm-notice'), all = [card, line, notice];
        const before = all.map(e => [e, e.hidden, e.className, [...e.childNodes]]), text = card.querySelector('[role=status]'), said = text.textContent;
        const name = e => e.classList[0];
        text.textContent = 'Placing people (0 of 4). You can already move the view.'; line.textContent = 'A person is taking unusually long to appear. Reloading the page may help.';
        const close = document.createElement('button'); close.textContent = 'Undo'; notice.className = 'rm-notice rm-error'; notice.replaceChildren('A person is taking unusually long to appear. Reloading the page may help.', close);
        for (const shown of [[card], [line], [notice], [card, line], [card, notice], [line, notice], all]) {
          for (const e of all) e.hidden = !shown.includes(e);
          const there = [...shown, document.querySelector('.rw-cameras')].filter(e => getComputedStyle(e).visibility !== 'hidden'), at = there.map(e => e.getBoundingClientRect());
          // the line alone waits, for the notice
          for (const e of shown) if (there.includes(e) === (e === line && shown.includes(notice))) wrong.push(name(e) + ' of ' + shown.map(name));
          for (let i = 0; i < at.length; i++) for (let j = 0; j < i; j++)
            if (at[i].left < at[j].right && at[j].left < at[i].right && at[i].top < at[j].bottom && at[j].top < at[i].bottom) wrong.push(name(there[j]) + ' over ' + name(there[i]));
        }
        for (const [e, hidden, cls, nodes] of before) { e.hidden = hidden; e.className = cls; e.replaceChildren(...nodes); }
        text.textContent = said; shell.style.setProperty('--rm-panel-width', was);
        return wrong;
      })()`), [], `messages at the lower edge, window ${width}, panel ${panel}`);
    }
    await cab.viewport(1280, 880);
    await cab.evaluate(`${button}.click()`);
    await wait(cab, `${state}.orbit.shown && ${state}.orbit.meshes.length && ${state}.equipment.orbit.includes('${box.id}')`);
    assert.deepEqual([...(await cab.evaluate(state)).orbit.meshes].sort(), systems);
    assert(await cab.evaluate(`!document.querySelector('.rv-cabling-legend').hidden && document.querySelector('.rv-cabling-legend').textContent.includes('Cables')`));
    assert((await cab.evaluate("document.querySelector('.rm-object-list').textContent")).includes(box.label));
    await click(cab, "3D view");
    await wait(cab, `document.querySelector('.rv-stage').dataset.view==='plan' && ${state}.plan.systems.length && ${state}.equipment.plan.includes('${box.id}')`);
    assert.deepEqual([...(await cab.evaluate(state)).plan.systems].sort(), systems);
    // a cabling edit while shown is read again (the scene's version changed)
    const move = await command("parts.move", { part: box.id, x: box.x + .1 });
    assert(move.ok);
    await wait(cab, `${state}.version===${move.version}`);
    await cab.evaluate(`${button}.click()`);
    await wait(cab, `!${state}.plan.systems.length && !${state}.equipment.plan.length && document.querySelector('.rv-cabling-legend').hidden`);
    assert.equal(await cab.evaluate(`${button}.getAttribute('aria-pressed')`), "false");
    const linked = await browser.page(site + path + "#layers=cabling");
    await wait(linked, `document.querySelector('.rw-cabling')?.getAttribute('aria-pressed')==='true' && window.__synergonView && ${state}.orbit?.shown && ${state}.orbit.meshes.length`);
    await linked.evaluate(`Object.defineProperty(navigator.clipboard,'writeText',{value:async text=>{window.__copied=text;}})`);
    await click(linked, "Copy view link");
    await wait(linked, "window.__copied?.includes('#view=')");
    assert.deepEqual(JSON.parse(new URLSearchParams(new URL(await linked.evaluate("window.__copied")).hash.slice(1)).get("view")!).layers, ["cabling"]);
    assert.equal((await command("state", {})).version, move.version, "The cabling view changed the scene");
    await linked.close(); await cab.close();
    assert((await command(added ? "parts.remove" : "undo", added ? { part: "check-box" } : {})).ok);
  }
  // The homepage creates nothing on load. "Open demo" is the scene link of the Examples scene: each click a fresh session
  // of it, in the lighting view; the session is listed in My scenes, and the Examples scene itself never changes.
  const POSTS = "window.__posts=[];const f=window.fetch;window.fetch=(u,o)=>{if(o?.method==='POST')window.__posts.push(String(u));return f(u,o);}";
  const home = await browser.page("about:blank");
  await home.call("Page.addScriptToEvaluateOnNewDocument", { source: POSTS });
  await home.call("Page.navigate", { url: site + "/" });
  await wait(home, `document.querySelector('.hy-home') && document.querySelector('#home-demo')?.getAttribute('href')==='/?scene=${examples}'`);
  await Bun.sleep(300);
  assert.deepEqual(await home.evaluate("window.__posts"), [], "Loading the homepage created something");
  assert(!(await home.evaluate("document.body.innerText")).match(/Open a workspace|Open viewer|Rooms|Projects\n|Workspaces/));
  assert.equal(await home.evaluate("document.querySelector('.hy-home .hy-label').textContent"), "My scenes");
  const examplesVersion = (await readScene(site + "/api/scenes/" + examples)).view.version;
  const demoSession = "new URLSearchParams(location.search).get('session')";
  await home.evaluate("document.querySelector('#home-demo').click()");
  await wait(home, `new URLSearchParams(location.search).get('scene')==='${examples}' && /^[0-9a-f-]{36}$/.test(${demoSession} ?? '') && document.querySelector('.rv-stage')?.dataset.view==='3d' && document.querySelector('.rv-orbit canvas')`);
  // the lighting view: a demo opens in it (daylight dimmed so the scene's lighting shows); the lamp button in the view
  // controls turns it off and on again.
  const lampButton = "document.querySelector('.rw-lighting')";
  await wait(home, `${lampButton} && !${lampButton}.hidden`);
  await wait(home, `${lampButton}.getAttribute('aria-pressed')==='true' && document.querySelector('.rv-stage').classList.contains('rv-dim')`);
  await home.evaluate(`${lampButton}.click()`);
  await wait(home, `${lampButton}.getAttribute('aria-pressed')==='false' && !document.querySelector('.rv-stage').classList.contains('rv-dim')`);
  await home.evaluate(`${lampButton}.click()`);
  await wait(home, `${lampButton}.getAttribute('aria-pressed')==='true' && document.querySelector('.rv-stage').classList.contains('rv-dim')`);
  await home.evaluate(`${lampButton}.click()`);
  await wait(home, `${lampButton}.getAttribute('aria-pressed')==='false' && !document.querySelector('.rv-stage').classList.contains('rv-dim')`);
  // Room envelope › Lighting › Ceiling lights: switching them off is an edit of the session, and it turns this viewer's lighting view on.
  await home.evaluate("[...document.querySelectorAll('summary')].find(s=>s.textContent.includes('Ceiling lights')).click()");
  await home.evaluate("[...document.querySelectorAll('summary')].find(s=>s.textContent.includes('Ceiling lights')).parentElement.querySelector('.rm-check input').click()");
  await wait(home, `${lampButton}.getAttribute('aria-pressed')==='true'`);
  const demoScene = (await home.evaluate(demoSession)) as string, demoPath = (await home.evaluate("location.pathname + location.search")) as string;
  for (let i = 0; i < 50 && (await readScene(site + "/api/scenes/" + demoScene)).view.lighting?.ceiling?.on !== false; i++) await Bun.sleep(100);
  assert.equal((await readScene(site + "/api/scenes/" + demoScene)).view.lighting?.ceiling?.on, false, "Switching the ceiling lights off reaches the session");
  await home.evaluate(`${lampButton}.click()`);
  const removed = (await (await fetch(site + "/api/scenes/" + demoScene + "/command", { method: "POST", headers: { "content-type": "application/json", "x-synergon": "1" },
    body: JSON.stringify({ id: "parts.remove", args: { part: "display-a" } }) })).json()) as any;
  assert(removed.ok);
  // Open demo again: another session, furnished as the scene is; the Examples scene is as it was
  await home.call("Page.navigate", { url: site + "/" });
  await wait(home, `document.querySelector('#home-demo')?.getAttribute('href')==='/?scene=${examples}'`);
  await home.evaluate("document.querySelector('#home-demo').click()");
  await wait(home, `/^[0-9a-f-]{36}$/.test(${demoSession} ?? '') && ${demoSession}!=='${demoScene}' && document.querySelector('.rw-toolbar')`);
  const again = (await readScene(site + "/api/scenes/" + (await home.evaluate(demoSession)))).view;
  assert(again.assets.some((i: any) => i.id === "display-a"), "Open demo did not give a fresh session");
  assert.equal((await readScene(site + "/api/scenes/" + examples)).view.version, examplesVersion, "A session changed the Examples scene");
  // My scenes on the homepage: one entry per scene, the session it last showed; it opens that session. No "Rename".
  await home.call("Page.navigate", { url: site + "/" });
  await wait(home, "document.querySelector('.hy-home')");
  await home.evaluate("document.querySelector('.hy-scenes summary').click()");
  await wait(home, "document.querySelector('.hy-scenes a.hy-item')");
  const listed = (await home.evaluate("[...document.querySelectorAll('.hy-scenes a.hy-item')].map(a=>[a.textContent,a.getAttribute('href')])")) as [string, string][];
  assert.equal(listed.length, 1, JSON.stringify(listed));
  assert.equal(listed[0]![0], "Control room");
  assert(listed[0]![1].startsWith(`/?scene=${examples}&session=`) && !listed[0]![1].includes(demoScene), "My scenes lists the latest session: " + listed[0]![1]);
  assert(!(await home.evaluate("document.querySelector('.hy-home').textContent")).includes("Rename"));
  await home.evaluate("document.querySelector('.hy-scenes a.hy-item').click()");
  await wait(home, `location.pathname + location.search===${JSON.stringify(listed[0]![1])} && document.querySelector('.rw-toolbar')`);
  assert.notEqual(demoPath, listed[0]![1]);
  // a scene this site does not hold, while the other site gives no answer (the check has no internet)
  await home.call("Page.navigate", { url: site + "/?scene=00000000-0000-4000-8000-00000000abcd" });
  await wait(home, "document.querySelector('h1')?.textContent==='The other site could not be reached.'");

  console.log(
    "Passed the My scenes menu (keyboard, marks, Copy scene link, its list on the homepage), Open demo (no creation on load, a fresh session of the Examples scene on each click, the scene unchanged), a missing scene, asset isolation and sharing, room camera restoration, focused asset removal, operator POV, PNG export, reset/undo, trace and settings, and the cabling view (off by default with its equipment hidden, on in plan and 3D, read again on an edit, #layers=cabling).",
  );
} finally {
  await browser.close();
  service.close();
  rmSync(temp, { recursive: true, force: true });
}
