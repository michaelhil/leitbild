// The component page, /components/#<component>/<part>: every component of the library, on its own. One panel and one picture.
// The panel lists the components, or tells about one of them or one of its parts: facts with how each is known, parts, connections.
// All of it comes from the component's card (generator/component-cards.ts); nothing here knows a component by name.
import { comesOut, type CardList, type CardPart, type ComponentCard, type Fact } from "../../shared/component-card.ts";
import type { Simulation } from "../../shared/simulation.ts";
import type { ManifestWork } from "../../shared/manifest.ts";
import { BODIES } from "../../shared/reach.ts";
import type { JointValue } from "../../shared/pose.ts";
import type { RoomJoint, RoomRelease } from "../../shared/room.ts";
import { PLAIN, type Axis, type ComponentView, type Look, type Out, type Side } from "./component-view.ts";
import { startRun, type Running } from "./component-run.ts";
import { brief, startReach, type Scene } from "./component-reach.ts";
import { SIMULATIONS } from "../../simulations/index.ts";
import { covered, jobAddress, jobPanel, lookAt, MOVE_MS, stepsOf, summary, workAt, type Work } from "./component-job.ts";
import { isCurve, KNOWN, quantity, sorted, spread } from "./component-facts.ts";
import { button, h, refill } from "./dom.ts";
import { brand, icon } from "./room-controls.ts";
import { API } from "./room-paths.ts";

const read = async <T>(url: string): Promise<T> => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json() as Promise<T>; };
const address = (id: string, part?: string) => "#" + [id, ...(part ? part.split("/") : [])].map(encodeURIComponent).join("/");
const TABS = ["Facts", "Parts", "Connections", "Jobs", "Run"] as const;
/** Milliseconds one step of taking a model apart is shown in, and the longest putting it together again takes. */
const STEP_MS = 340, BACK_MS = 1400;
/** A model higher than this (metres) shows a person beside it from the start. */
const TALL = 2.5, MAIN = 8;
/** Where a model is seen from first. What a person works at or looks at shows its face to -x (the asset contract: x is the way its
 *  user looks), a seat to +x; a component of no such kind from +x. */
const sideOf = (r: RoomRelease): Side => r.layer || r.kind === "display" || r.kind === "desk" ? [-.86, .3, 1] : [.86, .3, 1];
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function startComponentApp() {
  document.title = "Components · Synergon"; document.body.className = "room-app"; document.body.replaceChildren();
  const panel = h("aside", "cp-panel"), stage = h("main", "cp-stage"), canvas = h("div", "cp-canvas"), tip = h("div", "cp-tip"), tools = h("div", "cp-tools"), note = h("div", "cp-note");
  tip.hidden = true; note.setAttribute("role", "status");
  stage.append(canvas, note, tools, tip);
  document.body.append(h("div", "cp-shell", panel, stage));

  const [list, { releases }] = await Promise.all([read<CardList>("/components/index.json"), read<{ releases: RoomRelease[] }>(API + "/catalog")]);
  let card: ComponentCard | undefined, part: CardPart | undefined, tab: typeof TABS[number] = "Facts", look: Look = PLAIN, view: ComponentView | undefined, turn = 0, find = "", person = false, moreOpen = false, before: Side | undefined;
  /** How many steps the model is taken apart, with the part of the next that is done; the job that is open, and what its briefing has uncovered. */
  let apart: number | undefined, work: Work | undefined, seen = new Set<string>(), run: Running | undefined, beside = false, reach: string | undefined;
  const kept = { who: BODIES[0]!.id }; let reachSide: HTMLElement | undefined, from: { label: string; href: string } | undefined;
  const cards = new Map<string, Promise<ComponentCard>>();
  const cardOf = (id: string) => { let c = cards.get(id); if (!c) cards.set(id, c = read<ComponentCard>(`/components/${encodeURIComponent(id)}.json`)); return c; };
  const release = () => releases.find((r) => r.id === card?.release);
  const partAt = (id?: string) => card?.parts.find((p) => p.id === id);
  const above = (p: CardPart): CardPart[] => { const q = partAt(p.parent); return q ? [...above(q), q] : []; };

  // ---- the picture
  async function viewer() {
    if (view) return view;
    const { ComponentView } = await import("./component-view.ts");
    view ??= new ComponentView(canvas, {
      pick(node) { if (work || run || reach) return; const p = card?.parts.find((q) => q.node === node); if (p !== part) choose(p, "picture"); },
      hover(node, x, y) {
        const p = node && card?.parts.find((q) => q.node === node); tip.hidden = !p; if (!p) return;
        const r = stage.getBoundingClientRect(); tip.textContent = p.label; tip.style.transform = `translate(${Math.min(x - r.left + 14, r.width - tip.offsetWidth - 8)}px, ${Math.max(8, y - r.top - 34)}px)`;
      },
    });
    (window as unknown as { __components: unknown }).__components = { view, look: () => look };
    return view;
  }
  const set = (change: Partial<Look>) => { look = { ...look, ...change }; view?.set(look); drawTools(); };

  async function stand(on: boolean) {
    person = on; drawTools();
    try { await view?.person(on, releases.find((r) => r.peopleUrl && !r.retained)); } catch { person = false; drawTools(); }
    if (!part && !work?.at) view?.fit();
  }

  /** A cut is looked at square on; closed again, the model is seen from where it was before. */
  const cutOpen = (cut: Look["cut"]) => { if (!look.cut) before = view!.side(); view!.halt(); apart = undefined; set({ cut, out: undefined, lit: undefined }); if (cut) view!.face(cut, part?.node); else view!.fit(part?.node, before); };
  /** Taken apart step by step, as far as the chosen part comes out, or all of it; and together again. */
  const steps = () => card?.ways?.length ?? 0;
  const stepName = (at: number) => { const n = Math.ceil(at), w = card!.ways![n - 1]; return w ? `${n} of ${steps()}: ${card!.parts.find((p) => p.node === w.node)?.label ?? ""}` : "Together"; };
  const outAt = (at: number): Out => Object.fromEntries(card!.ways!.map((w, i) => [w.node, Math.min(1, Math.max(0, at - i))]));
  const apartTo = (at: number) => {
    apart = at; look = { ...look, out: outAt(at), lit: at > 0 ? [card!.ways![Math.ceil(at) - 1]!.node] : undefined }; view?.set(look);
    const s = tools.querySelector<HTMLInputElement>(".cp-steps"), o = tools.querySelector("output"); if (s && document.activeElement !== s) s.value = String(at); if (o) o.textContent = stepName(at);
  };
  function takeApart(on: boolean) {
    const from = apart ?? 0, to = !on ? 0 : part && comesOut(card!, part)?.last || steps(); if (look.cut) look = { ...look, cut: undefined };
    if (on) { apart = from; drawTools(); } view!.set(look); view!.fit(undefined, undefined, false, [outAt(to)]);
    view!.play(to > from ? (to - from) * STEP_MS : Math.min(BACK_MS, (from - to) * STEP_MS), (t) => { apartTo(t === 1 ? to : from + (to - from) * t); if (t === 1 && !on) { apart = undefined; set({ out: undefined, lit: undefined }); } });
  }
  /** The step of the job that is open: its parts move once, then the picture stands still, and what went back on is seen closer.
   *  `moves` false: as it is when done. */
  function playStep(moves = true) {
    const w = work!, { about, outs, moving, settled } = lookAt(card!, w, 1);
    const asked = covered(w, seen), cut = w.job.steps[w.at - 1]?.cut, side = look.cut || look.covers?.length || !about.length ? sideOf(release()!) : undefined, t0 = (moves && moving) || asked ? 0 : 1;
    const show = (t: number) => { look = lookAt(card!, w, t).look; if (cut) look.cut = view!.cutAt(undefined, about[0]); view!.set(look); if (t === 1 && settled) view!.fit(settled.nodes, settled.from ?? (t0 ? side : undefined), false, [settled.out]); };
    if (!view?.placed) return; view.halt(); show(t0); if (cut) view.face(look.cut!, about[0]); else if (!(t0 === 1 && settled)) view.fit(about, side, false, outs);
    if (t0 === 0 && !asked) view.play(moving * MOVE_MS, show);
  }
  const walk = (by: number) => { const all = stepsOf(work!), i = all.indexOf(work!.at) + by; return i >= 0 && i < all.length ? jobAddress(card!, work!.job, work!.briefing, all[i]!) : undefined; };
  function drawTools() {
    if (!card || !release()) { tools.replaceChildren(); return; }
    const cut = look.cut, press = (label: string, on: boolean, run: () => void, title?: string) => { const b = button(label, run, "cp-tool"); b.setAttribute("aria-pressed", String(on)); if (title) b.title = title; return b; };
    if (reach) { tools.replaceChildren(); view?.above(0); return; }
    if (run) { const row = h("div", "cp-bar", ...run.bar); tools.replaceChildren(row); view?.above(stage.getBoundingClientRect().bottom - row.getBoundingClientRect().top); return; }
    if (work) {
      const all = stepsOf(work), go = (label: string, by: number, main = false) => { const b = press(label, false, () => { const to = walk(by); if (to) location.hash = to; }); b.removeAttribute("aria-pressed"); if (!walk(by)) b.setAttribute("aria-disabled", "true"); if (main) b.classList.add("cp-main"); return b; };
      const again = press("Again", false, () => playStep(), "Show the movement of this step again"); again.removeAttribute("aria-pressed"); again.disabled = !lookAt(card, work, 1).moving || covered(work, seen);
      const fit = button("", () => { const { about, outs, settled } = lookAt(card!, work!, 1), end = settled && !covered(work!, seen); view?.fit(end ? settled.nodes : about, undefined, false, end ? [settled.out] : outs); }, "cp-tool cp-square"); fit.append(icon("fit")); fit.title = "Show what the step is about"; fit.setAttribute("aria-label", fit.title);
      const row = h("div", "cp-bar", go("Back", -1), h("output", "cp-count", `${all.indexOf(work.at)} of ${all.length - 1}`), go("Next", 1, true), again, fit);
      refill(tools, row); view?.above(stage.getBoundingClientRect().bottom - row.getBoundingClientRect().top); return;
    }
    const row = h("div", "cp-bar", press("Cut open", !!cut, () => cutOpen(cut ? undefined : view!.cutAt(undefined, part?.node))));
    if (cut) {
      const slide = h("input"); slide.type = "range"; slide.min = "0"; slide.max = "1"; slide.step = ".002"; slide.value = String(cut.away > 0 ? 1 - cut.at : cut.at); slide.setAttribute("aria-label", "Where it is cut");
      slide.oninput = () => { look = { ...look, cut: { ...look.cut!, at: cut.away > 0 ? 1 - Number(slide.value) : Number(slide.value) } }; view?.set(look); };
      const way = (label: string, axis: Axis) => press(label, cut.axis === axis, () => cutOpen(view!.cutAt(axis, part?.node)), `Cut across: ${label.toLowerCase()}`);
      row.append(slide, h("span", "cp-ways", way("Front", "x"), way("Side", "y"), way("Top", "z")));
    }
    if (steps()) {
      row.append(press("Take apart", apart !== undefined, () => takeApart(apart === undefined), "One part after the other, in the order they come off"));
      if (apart !== undefined) {
        const slide = h("input", "cp-steps"), out = h("output", "cp-step", stepName(apart)); slide.type = "range"; slide.min = "0"; slide.max = String(steps()); slide.step = ".02"; slide.value = String(apart); slide.setAttribute("aria-label", "How far it is taken apart");
        slide.oninput = () => { view?.halt(); apartTo(Number(slide.value)); slide.setAttribute("aria-valuetext", out.textContent!); };
        row.append(slide, out);
      }
    }
    const fit = button("", () => view?.fit(part?.node), "cp-tool cp-square"); fit.append(icon("fit")); fit.title = part ? "Show the part closer" : "Show all of it"; fit.setAttribute("aria-label", fit.title);
    if (releases.some((r) => r.peopleUrl && !r.retained)) row.append(press("Person", person, () => void stand(!person), "Somebody of average height beside it, for its size"));
    row.append(fit);
    if (look.hidden.length) row.append(press(`Show ${look.hidden.length} hidden`, false, () => set({ hidden: [] })));
    tools.replaceChildren(row); view?.above(stage.getBoundingClientRect().bottom - row.getBoundingClientRect().top);
  }

  // ---- the panel
  const links = (names: unknown[]) => {
    const found = names.map((n) => card!.parts.find((p) => p.id === n || (p.parent === part?.parent && p.id.split("/").at(-1) === n)));
    return found.every((p) => p) ? h("span", "cp-links", ...found.map((p) => partLink(p!))) : undefined;
  };
  const partLink = (p: CardPart) => { const a = h("a", "cp-link", p.label); a.href = address(card!.id, p.id); return a; };
  function factRow(f: Fact): HTMLElement {
    const known = f.known ? KNOWN[f.known] ?? { word: f.known, means: "", tone: "weak" as const } : undefined, text = quantity(f), vs = [f.value].flat();
    const numbers = isCurve(f), list = !text && Array.isArray(f.value) && links(f.value);
    const lines = !text && !numbers && !list && vs.length > 1 && vs.some((v) => String(v).includes(" ")) ? h("span", "cp-lines", ...vs.map((v) => h("span", null, String(v)))) : undefined;
    const words = !text && !numbers && !list && f.value !== undefined ? vs.map((v) => v === true ? "Yes" : v === false ? "No" : String(v)).join(", ") : undefined;
    const row = h("details", "cp-fact" + (words && words.length > 26 ? " cp-long" : ""), h("summary", null, h("span", "cp-name", f.label),
      h("span", "cp-value" + (f.value === undefined ? " cp-unset" : ""), f.fault ? "Not usable" : f.each ? "Set by each plant" : f.value === undefined ? "Not known" : text ?? (numbers ? curve(vs as number[]) : list || lines || words || "")),
      known && h("span", "cp-known cp-" + known.tone, (words || list) && f.known === "assumed" ? "Our judgement" : known.word)));
    const body = h("div", "cp-why");
    if (f.fault) body.append(h("p", null, f.fault));
    if (f.value === undefined) body.append(h("p", null, f.each ? "A plant that uses it states its own value" + (f.unit ? `, in ${f.unit}.` : ".") : "It is needed, and no public source gives it."));
    if (f.evidence) body.append(h("p", null, f.evidence)); else if (known) body.append(h("p", null, known.means));
    for (const s of spread(f)) body.append(h("p", null, s));
    if (numbers) body.append(h("p", "cp-fine", (vs as number[]).map((v) => Number(v.toPrecision(3))).join(", ") + (f.unit ? " " + f.unit : "")));
    row.append(body); return row;
  }
  /** The first facts stated are the main ones; a long list folds the rest away. */
  function factList(facts: readonly Fact[]): Node[] {
    const all = sorted(facts), main = all.length > MAIN + 2 ? all.slice(0, MAIN) : all, more = all.slice(main.length), out: Node[] = main.length ? [h("div", "cp-facts", ...main.map(factRow))] : [];
    if (more.length) { const fold = h("details", "cp-fold", h("summary", null, `${more.length} more facts`), h("div", "cp-facts", ...more.map(factRow))); fold.open = moreOpen; fold.ontoggle = () => { moreOpen = fold.open; }; out.push(fold); }
    return out;
  }
  function adjusters(r: RoomRelease): Node[] {
    const joints = r.joints.filter((j) => !j.locked && typeof j.neutral === "number"); if (!joints.length) return [];
    // a slide that is counted from where it was drawn has no height or length of its own to tell, only how far it has moved
    const show = (j: RoomJoint, v: number) => {
      const turns = j.type === "revolute", n = turns ? v * 180 / Math.PI : v * 100, q = quantity({ value: n, unit: turns ? "deg" : "cm" })!;
      return turns || j.neutral !== 0 ? q : Math.abs(n) < .05 ? "As drawn" : n > 0 ? "+" + q : q;
    };
    // "Seat position: height" stands under "Seat position"
    const words = (j: RoomJoint) => { const [section, name] = (j.label ?? j.id).split(": ") as [string, string?]; return name ? { section: section === "Other" ? "" : section, name: upper(name) } : { section: "", name: upper(section) }; };
    const sections = [...new Set(joints.map((j) => words(j).section))];
    return [h("h2", "cp-head2", "Adjustments"), ...sections.map((section) => h("div", "cp-adjust", section ? h("h3", null, section) : null, ...joints.filter((j) => words(j).section === section).map((j) => {
      const at = Number(look.pose[j.id] ?? j.neutral), s = h("input"), out = h("output", null, show(j, at)); s.type = "range"; s.min = String(j.lower); s.max = String(j.upper); s.step = "any"; s.value = String(at);
      s.oninput = () => { look = { ...look, pose: { ...look.pose, [j.id]: Number(s.value) as JointValue } }; view?.set(look); out.textContent = show(j, Number(s.value)); };
      return h("label", null, h("span", null, words(j).name), out, s);
    })))];
  }
  function tree(parent?: string): HTMLElement {
    return h("ul", "cp-tree", ...card!.parts.filter((p) => p.parent === parent).map((p) => {
      const row = h("li", null, partLink(p)); if (p === part) row.firstElementChild!.setAttribute("aria-current", "true");
      if (p.node && look.hidden.includes(p.node)) row.classList.add("cp-off");
      if (card!.parts.some((q) => q.parent === p.id)) row.append(tree(p.id)); return row;
    }));
  }
  function body(): Node[] {
    const c = card!, r = release();
    if (tab === "Parts") return [tree()];
    if (tab === "Jobs") return [h("div", "cp-joblist", ...(c.jobs ?? []).map((j) => { const a = h("a", "cp-item", h("span", null, h("strong", null, j.label), h("small", null, summary(j)))); a.href = jobAddress(c, j); return a; }), ...(c.work ? [h("h2", "cp-head2", "Can people see and reach it?"), ...c.work.map((w) => { const a = h("a", "cp-item", h("span", null, h("strong", null, w.label), h("small", null, brief(w)))); a.href = address(c.id, "reach/" + w.id); return a; })] : []))];
    if (tab === "Connections") return [h("div", "cp-ports", ...c.ports.map((p) => h("section", null, h("h3", null, p.label), h("p", "cp-fine", { in: "Into the component", out: "Out of the component", both: "Both ways" }[p.dir] ?? p.dir),
      h("div", "cp-facts", ...p.facts.flatMap((n) => c.facts.filter((f) => f.name === n)).map(factRow)))))];
    if (part) { const facts = factList(part.facts); return facts.length ? facts : [h("p", "cp-none", "Nothing is stated about this part yet.")]; }
    const size = c.size && h("p", "cp-size", `As drawn: ${c.size.slice(0, 2).map((v) => v.toFixed(2)).join(" × ")} m, ${c.size[2].toFixed(2)} m high`);
    return [...(size ? [size] : []), ...(r && !c.root ? adjusters(r) : []), ...factList(c.facts)];
  }
  function drawCard() {
    const c = card!, has = { Facts: true, Parts: c.parts.length > 0, Connections: c.ports.length > 0, Jobs: !part && !!(c.jobs?.length || c.work?.length), Run: !part && !!c.simulation };
    const crumbs = h("nav", "cp-crumbs"); crumbs.setAttribute("aria-label", "Where you are");
    const up = (label: string, href: string) => { const a = h("a", null, label); a.href = href; return a; };
    crumbs.append(up("All components", "#"), ...(part ? [up(c.label, address(c.id)), ...above(part).map((p) => up(p.label, address(c.id, p.id)))] : []));
    const head = h("header", "cp-head", crumbs, h("h1", null, part?.label ?? c.label));
    if (part && part.node && release()) {
      const node = part.node, rest = (label: string, value: Look["rest"]) => { const b = button(label, () => { set({ rest: value }); view?.fit(value === "shown" ? undefined : node); drawCard(); }); b.setAttribute("aria-pressed", String(look.rest === value)); return b; };
      const off = look.hidden.includes(node);
      head.append(h("div", "cp-part", h("span", "cp-ways", rest("With the rest", "shown"), rest("Rest faded", "faded"), rest("Alone", "hidden")),
        button(off ? "Show it" : "Hide it", () => { set({ hidden: off ? look.hidden.filter((n) => n !== node) : [...look.hidden, node] }); drawCard(); }, "cp-quiet")));
    }
    const type = part ? part.type : undefined, other = type && list.some((x) => x.id === type) ? type : undefined;
    if (other) head.append(h("p", "cp-fine", "The same component on its own: ", up(list.find((x) => x.id === other)!.label, address(other))));
    if (!part && c.within?.length) head.append(h("p", "cp-fine", "See it in place: ", ...c.within.flatMap((w, i) => [i ? ", " : "", up(w.label, address(w.id, w.part))])));
    const about = part ? part.about : c.about; if (about) head.append(h("p", "cp-about", about));
    if (!part && c.runs) head.append(h("p", "cp-fine", "In a whole plant: ", ...c.runs.map((r) => { const a = h("a", "cp-out", r.label + " ↗"); a.href = r.href; a.target = "_blank"; a.rel = "noopener"; return a; })));
    const tabs = h("div", "cp-tabs", ...TABS.filter((t) => has[t]).map((t) => { const b = button(t, () => { if (t === "Run") location.hash = address(c.id, "run"); else { tab = t; drawCard(); } }); b.setAttribute("aria-pressed", String(t === tab)); return b; }));
    const scroll = h("div", "cp-scroll", ...body()), kept = panel.querySelector(".cp-scroll"), same = panel.dataset.shows === [c.id, part?.id, tab].join("|"), top = kept?.scrollTop ?? 0;
    panel.replaceChildren(h("div", "cp-brand", brand()), head, tabs, scroll); panel.dataset.shows = [c.id, part?.id, tab].join("|"); if (same) scroll.scrollTop = top;
  }
  function drawJob() {
    const c = card!, w = work!, key = [c.id, w.job.id, w.briefing].join("|"), same = panel.dataset.shows === key, top = panel.querySelector(".cp-scroll")?.scrollTop ?? 0;
    const crumbs = h("nav", "cp-crumbs"); crumbs.setAttribute("aria-label", "Where you are"); for (const [label, href] of [["All components", "#"], [c.label, address(c.id)]]) { const a = h("a", null, label); a.href = href!; crumbs.append(a); }
    const scroll = h("div", "cp-scroll cp-jobscroll"), [ways, steps] = jobPanel(c, w, factRow, seen, () => { drawJob(); drawTools(); if (!covered(w, seen)) playStep(); });
    scroll.append(steps!, h("p", "cp-foot cp-after", w.job.note)); refill(panel, h("div", "cp-brand", brand()), h("header", "cp-head", crumbs, h("h1", null, w.job.label), ways!), scroll, h("p", "cp-foot", w.job.note)); panel.dataset.shows = key;
    if (same) scroll.scrollTop = top;
    // the open step always stands in the same place; another redraw leaves it where the reader has moved it
    const open = scroll.querySelector<HTMLElement>(".cp-open"), step = String(w.at); if (open && (!same || panel.dataset.step !== step)) scroll.scrollTop = Math.max(0, open.offsetTop - 8); panel.dataset.step = step;
    document.title = `${w.job.label} · ${c.label} · Synergon`;
  }
  /** The simulation: the model cut open, what turns left whole inside it; what a reading is about is lit, what is past a limit marked. */
  function openRun(sim: Simulation) {
    const c = card!, nodes = (places: readonly string[]) => places.flatMap((at) => { const [id, made] = at.split(":"), node = c.parts.find((p) => p.id === id)?.node; return node ? [made ? `${node}:${made}` : node] : []; }), turning = sim.turns?.parts ?? []; let marked = "{}";
    part = undefined; apart = undefined; view?.halt(); if (view && turning.length) { const cut = view.cutAt(); look = { ...PLAIN, cut, whole: nodes(turning) }; view.set(look); view.face(cut); } else { look = PLAIN; view?.set(look); view?.fit(undefined, sideOf(release()!)); }
    run = startRun(c, sim, { row: factRow, light: (parts) => { look = { ...look, lit: nodes(parts) }; view?.set(look); }, turn: (parts, angle) => view?.turn(nodes(parts), angle),
      mark: (parts) => { const now = JSON.stringify(parts); if (now === marked) return; marked = now; look = { ...look, marks: Object.fromEntries(Object.entries(parts).flatMap(([id, grave]) => nodes([id]).map((n) => [n, grave]))) }; view?.set(look); } });
    const crumbs = h("nav", "cp-crumbs"); crumbs.setAttribute("aria-label", "Where you are"); for (const [label, href] of [["All components", "#"], [c.label, address(c.id)]]) { const a = h("a", null, label); a.href = href!; crumbs.append(a); }
    panel.replaceChildren(h("div", "cp-brand", brand()), h("header", "cp-head", crumbs, h("h1", null, sim.label), ...run.head), h("div", "cp-scroll cp-jobscroll cp-run", ...run.body), h("p", "cp-foot", run.note)); panel.dataset.shows = c.id + "|run";
    if (run.aside) stage.append(run.aside); drawTools(); document.title = `${sim.label} · ${c.label} · Synergon`;
  }
  /** Who can see and reach a piece of work through an opening: a person stands there, what comes out before it is gone, and the wall is an
   *  outline, for the work is behind it. */
  function openReach(w: ManifestWork) {
    const c = card!, ways = (c.ways ?? []).map((x) => x.node), gone = ways.slice(0, Math.max(0, ways.indexOf(w.node))), first = reach !== w.id; let asked = 0;
    part = undefined; apart = undefined; reach = w.id; view?.halt(); look = { ...PLAIN, hidden: gone, faint: [w.opening.node] }; view?.set(look);
    const show = async (s: Scene, now = false) => {
      const a = s.opening / w.opening.count * 2 * Math.PI, mine = ++asked; if (!now && !view?.placed) return;
      await view?.person(true, releases.find((x) => x.peopleUrl && !x.retained), { opening: w.opening, k: s.opening, feet: s.feet, edge: s.edge, sex: s.body.sex, shape: s.body.shape, points: s.points }).catch(() => {});
      if (mine === asked && reach === w.id && !fitted) { fitted = true; view?.fit([w.node, w.opening.node], [Math.cos(a - 1.05), .34, -Math.sin(a - 1.05)]); }
    };
    let fitted = !first; const parts = startReach(c.work!, w, (x) => address(c.id, "reach/" + x.id), (s) => void show(s), kept);
    const crumbs = h("nav", "cp-crumbs"); crumbs.setAttribute("aria-label", "Where you are"); for (const [label, href] of [["All components", "#"], [c.label, address(c.id)], ...(from ? [[from.label, from.href]] : [])]) { const a = h("a", null, label); a.href = href!; crumbs.append(a); }
    reachSide?.remove(); reachSide = parts.aside; stage.append(reachSide);
    panel.replaceChildren(h("div", "cp-brand", brand()), h("header", "cp-head", crumbs, h("h1", null, "See and reach"), ...parts.head), h("div", "cp-scroll cp-jobscroll cp-reach", ...parts.body), h("p", "cp-foot", parts.note)); panel.dataset.shows = c.id + "|reach";
    drawTools(); document.title = `See and reach · ${c.label} · Synergon`;
  }
  function drawList() {
    const search = h("input", "cp-search"); search.type = "search"; search.placeholder = "Find a component"; search.setAttribute("aria-label", "Find a component"); search.value = find;
    const rows = h("div", "cp-list");
    const shown = (from: string) => list.some((x) => x.from === from && x.model);       // what can be looked at comes first
    const fill = () => {
      const q = find.trim().toLowerCase(), hits = list.filter((x) => (x.label + " " + x.from).toLowerCase().includes(q));
      rows.replaceChildren(...[...new Set(hits.map((x) => x.from))].sort((a, b) => Number(shown(b)) - Number(shown(a)) || a.localeCompare(b)).flatMap((from) => [h("h2", "cp-head2", from), ...hits.filter((x) => x.from === from).map((x) => {
        const a = h("a", "cp-item", icon(x.model ? "cube" : "layers"), h("span", null, x.label), x.parts ? h("small", null, x.parts === 1 ? "1 part" : `${x.parts} parts`) : null); a.href = address(x.id); return a;
      })]), ...(hits.length ? [] : [h("p", "cp-none", "No component has that name.")]));
    };
    search.oninput = () => { find = search.value; fill(); }; fill();
    panel.replaceChildren(h("div", "cp-brand", brand()), h("header", "cp-head", h("h1", null, "Components"), search), h("div", "cp-scroll", rows)); panel.dataset.shows = "list"; delete stage.dataset.state;
  }

  /** A part chosen in the panel may be inside: the rest fades. One picked in the picture is in view already. */
  function choose(p: CardPart | undefined, from: "picture" | "panel") {
    part = p; tab = p && tab === "Connections" ? "Facts" : tab === "Parts" && from === "picture" ? "Facts" : tab;
    const node = p?.node; look = { ...look, part: node, rest: !node ? "shown" : from === "panel" ? "faded" : look.rest === "hidden" ? "shown" : look.rest, hidden: node ? look.hidden.filter((n) => n !== node) : look.hidden };
    if (from === "panel" && look.cut && view) look.cut = view.cutAt(look.cut.axis, node);      // a cut goes with what is chosen
    history.replaceState(null, "", address(card!.id, p?.id)); view?.set(look); drawTools(); drawCard();
    document.title = `${p ? p.label + " · " : ""}${card!.label} · Synergon`;
    if (from === "panel") view?.fit(node);
  }
  async function go() {
    const [id, ...rest] = location.hash.slice(1).split("/").map(decodeURIComponent), mine = ++turn;
    const left = work, reached = card?.id === id && reach, ran = run ?? reached; work = undefined; if (rest[0] !== "reach" || !reached) reach = undefined; if (run) { run.stop(); run.aside?.remove(); run = undefined; }
    if (!id) { card = part = undefined; apart = undefined; look = PLAIN; view?.hide(); canvas.hidden = true; note.textContent = ""; note.replaceChildren(h("p", null, "Choose a component.")); drawTools(); drawList(); document.title = "Components · Synergon"; return; }
    if (card?.id !== id) {
      if (!list.some((x) => x.id === id)) { location.hash = ""; return; }
      const next = await cardOf(id); if (mine !== turn) return;
      card = next; part = undefined; tab = "Facts"; look = PLAIN; apart = undefined; note.replaceChildren();
      const r = release(); canvas.hidden = !r; work = rest[0] === "jobs" ? workAt(card, rest.slice(1)) : undefined; part = partAt(rest.join("/")); if (work) drawJob(); else drawCard(); drawTools();
      if (!r) { view?.hide(); note.replaceChildren(h("div", "cp-nomodel", h("strong", null, card.label), h("p", null, "No 3-D model of its own yet."))); return; }
      stage.dataset.state = "loading"; note.replaceChildren(h("p", null, "Loading the model."));
      try {
        const v = await viewer(); v.partOf = (node) => { let o = v.placed?.objects.get(node) ?? null; while (o && !card!.parts.some((p) => p.node === o!.userData.id)) o = o.parent; return o?.userData.id as string | undefined; };
        if (!await v.show(r, () => mine === turn, card.root, sideOf(r), card.ways)) return;
        note.replaceChildren(); v.set(look); person = false; stage.dataset.state = "ready"; if ((r.height ?? 0) > TALL && !card.root) void stand(true); else drawTools();
      } catch (e) { if (mine === turn) { note.replaceChildren(h("p", null, "The model did not load. " + (e instanceof Error ? e.message : ""))); stage.dataset.state = "failed"; } return; }
    }
    if (!reach) { reachSide?.remove(); reachSide = undefined; }
    if (reached && !reach) { look = PLAIN; await stand(beside); if (mine !== turn) return; }
    work = rest[0] === "jobs" ? workAt(card, rest.slice(1)) : undefined;
    if (work) {
      if (!left || left.job !== work.job) seen = new Set(); const all = work.job.steps, back = left?.job === work.job && left.at > work.at;
      if (!left) { part = undefined; apart = undefined; beside = person; } const wanted = beside && !work.at; if (person !== wanted) await stand(wanted); if (mine !== turn) return; drawJob(); drawTools(); if (!left || left.at !== work.at || left.job !== work.job) playStep(!back && all.length > 0); return;
    }
    if (rest[0] === "run" && card.simulation) { const { simulation } = await SIMULATIONS[card.id]!.load(); if (mine === turn) openRun(simulation); return; }
    const through = rest[0] === "reach" ? card.work?.find((w) => w.id === rest[1]) : undefined; if (through) { if (!reached) { if (!left) beside = person; from = left ? { label: left.job.label, href: jobAddress(card, left.job, left.briefing, left.at) } : undefined; } openReach(through); return; }
    if (left && person !== beside) void stand(beside);
    if (left || ran) { look = PLAIN; view?.halt(); view?.set(look); tab = left || reached ? "Jobs" : "Facts"; drawTools(); view?.fit(undefined, sideOf(release()!)); }
    const p = partAt(rest.join("/")); if (p !== part || p) choose(p, "panel"); else { drawCard(); document.title = `${card!.label} · Synergon`; }
  }
  addEventListener("hashchange", () => void go());
  addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key === "Escape" && part) choose(undefined, "picture"); });
  await go();
}

/** A curve's values as a small line. */
function curve(vs: number[]): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), line = document.createElementNS(NS, "polyline"), lo = Math.min(...vs), hi = Math.max(...vs);
  svg.setAttribute("viewBox", "0 0 72 20"); svg.setAttribute("class", "cp-curve"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `${vs.length} values`);
  line.setAttribute("points", vs.map((v, i) => `${(1 + i / (vs.length - 1) * 70).toFixed(1)},${(18 - (v - lo) / (hi - lo || 1) * 16).toFixed(1)}`).join(" ")); svg.append(line); return svg;
}
