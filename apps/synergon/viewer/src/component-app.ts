// The component page, /components/#<component>/<part>?…: every component of the library, on its own. One panel and one picture.
// The panel lists the components, or tells about one of them or one of its parts: facts with how each is known, parts, connections.
// All of it comes from the component's card (generator/component-cards.ts); nothing here knows a component by name.
// One address, one picture: the address says all that is shown (component-address.ts), and what it leaves out is as the component first
// opens. A link goes to another address. What is set on the page is said in it: by `set`, which tells the panel again, or by `say`.
import { boxOr } from "../../packages/place/cargo.ts";
import { comesOut, type CardList, type CardPart, type ComponentCard, type Fact } from "../../shared/component-card.ts";
import type { Job } from "../../shared/job.ts";
import type { Simulation } from "../../shared/simulation.ts";
import type { ManifestWork } from "../../shared/manifest.ts";
import { withFollowers, type JointValue } from "../../shared/pose.ts";
import type { RoomJoint, RoomRelease } from "../../shared/room.ts";
import { adjWords } from "../../shared/words.ts";
import { hrefOf, readAt, valueText, type At } from "./component-address.ts";
import { outSide, PLAIN, sideAt, type Axis, type ComponentView, type Look, type Out, type Side } from "./component-view.ts";
import { holdPart, leaders, moveCard, moveRow, settingRow, type Change, type Values } from "./component-move.ts";
import { Lesson } from "./component-lesson.ts";
import { startRun, type Running } from "./component-run.ts";
import { brief, startReach, type Reaching, type Scene } from "./component-reach.ts";
import { place } from "../../shared/reach.ts";
import { SIMULATIONS } from "../../simulations/index.ts";
import { covered, jobPanel, lookAt, partsOf, MOVE_MS, stepsOf, summary, workAt, type Work } from "./component-job.ts";
import { isCurve, KNOWN, quantity, sorted, spread } from "./component-facts.ts";
import { away, button, h, link, linked, refill, relink } from "../../packages/bar/dom.ts";
import { deviceNames, eyeInHand, eyeWorks, ownKeys, ownMouse, SHIPPED } from "@leitbild/view"; import { openSetUp } from "@leitbild/view/set-up";
import { brand, iconAction, linkButton, wirePanel } from "./room-controls.ts"; import { icon } from "../../packages/bar/icons.ts";
import { API } from "./room-paths.ts";
import type { HeadsetOffer } from "./headset.ts";
import { headsetOffers } from "./headset-offer.ts";

const read = async <T>(url: string): Promise<T> => { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json() as Promise<T>; };
/** Milliseconds one step of taking a model apart is shown in, and the longest putting it together again takes. */
const STEP_MS = 340, BACK_MS = 1400;
/** The same for a joint that goes from end to end. */
const GO_MS = 600;
/** A model higher, longer or wider than this (metres) shows a person beside it from the start: without one its size cannot be told. So does equipment that is smaller than `SMALL`
 *  in every way and is not laid in a room, as furniture and sockets are, whose size everybody knows. */
const TALL = 2.5, SMALL = 1.4, MAIN = 8;
/** Where a model is seen from first. What a person works at or looks at shows its face to -x (the asset contract: x is the way its
 *  user looks), a seat to +x; a component of no such kind from +x. */
const sideOf = (r: RoomRelease): Side => r.layer || r.kind === "display" || r.kind === "desk" ? [-.86, .3, 1] : [.86, .3, 1];
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A cut in the address: which side is taken away and how far along the model, "y,0.42" or "-x"; without a number, through the middle. */
const CUT = /^(-?)([xyz])(?:,(0(?:\.\d+)?|1))?$/, cutText = (c: NonNullable<Look["cut"]>, at = true) => (c.away < 0 ? "-" : "") + c.axis + (at ? "," + Number(c.at.toFixed(3)) : "");
/** What a driven job is called where it is read and not driven. */
const BRIEF = "Pre-job brief";
/** What a name in the address stands for, where that is another word. */
const GONE: Record<string, string> = { tab: "view", reach: "piece of work", apart: "part", hidden: "part" };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** In another page's frame (`?framed`): the picture and its bar alone, and the chosen part's words over it. It says two words to the page round it, and hears none (wiki 50-implementation, framed-page). */
const FRAMED = new URLSearchParams(location.search).has("framed"), toFrame = (type: "ready" | "leave") => window.parent.postMessage({ type }, "*");

/** The scene a component stands in, opened so that one sees into it. */
const sceneOf = (scene: string) => "/?scene=" + encodeURIComponent(scene) + (FRAMED ? "&framed=" : "") + "#open=cut";

export async function startComponentApp() {
  document.title = "Components · Synergon"; document.body.className = "room-app"; document.body.replaceChildren();
  const panel = h("aside", "cp-panel"), stage = h("main", "cp-stage"), canvas = h("div", "cp-canvas"), tip = h("div", "cp-tip"), tools = h("div", "cp-tools"), note = h("div", "cp-note"), move = h("section", "cp-move"), inside = h("div", "cp-inside");
  tip.hidden = true; note.setAttribute("role", "status"); panel.id = "component-panel"; panel.setAttribute("aria-label", "About the component");
  stage.append(canvas, note, tools, move, tip); move.hidden = true; move.setAttribute("aria-label", "Move"); move.addEventListener("pointermove", (e) => e.stopPropagation()); panel.append(h("div", "cp-brand", brand()), inside);
  const hide = iconAction("Collapse panel", () => {}, "back"), open = iconAction("Open panel", () => {}, "next"), grip = h("div", "rm-grip"), shell = h("div", "cp-shell", panel, grip, hide, stage, open), caption = h("div", "cp-caption");
  if (FRAMED) { shell.classList.add("cp-framed"); caption.setAttribute("role", "status"); stage.append(caption); }
  hide.classList.add("rm-edge-tab", "rm-hide"); open.classList.add("rm-edge-tab", "rm-reopen"); document.body.append(shell);
  wirePanel(shell, panel, grip, open, hide, { key: "synergon.componentPanelWidth", min: 320, max: 640, start: 400, leave: 360, narrow: "(max-width: 760px)", over: false });

  const [list, { releases }] = await Promise.all([read<CardList>("/components/index.json"), read<{ releases: RoomRelease[] }>(API + "/catalog")]);
  /** What the address says, and what follows from it, which only `go` sets. `gone`: what it named that is not there (any more). */
  let at: At = readAt(location.hash), card: ComponentCard | undefined, part: CardPart | undefined, work: Work | undefined, through: ManifestWork | undefined, run: Running | undefined, reaching: Reaching | undefined, gone = "";
  /** What is drawn at this moment: while something moves, or is being slid, ahead of the address. `apart`: how many steps it is taken apart.
   *  `framed`: what the camera was last turned to, empty before the first time. */
  let look: Look = PLAIN, apart = 0, framed = "", beside: boolean | undefined, stood: Scene | undefined, view: ComponentView | undefined, ready: Promise<boolean> | undefined;
  let turn = 0, going = 0, find = "", left = 0, moreOpen = false, seen = new Set<string>(), words: string[] = [], later = 0;
  const to = (change: At) => hrefOf({ ...at, ...change });
  /** At rest only: a browser stops listening to a page that changes its address too often. */
  const write = () => { clearTimeout(later); later = 0; if (hrefOf(at) !== (location.hash || "#")) try { history.replaceState(null, "", hrefOf(at)); } catch { later = window.setTimeout(write, 1000); } };
  const put = (change: At) => { at = { ...at, ...change }; relink(shell); clearTimeout(later); later = window.setTimeout(write, 250); };
  const say = (change: At) => { put(change); entitle(); picture(false); }, set = (change: At) => { put(change); void go(); };
  const copy = linkButton(() => { write(); return location.href; });
  (window as unknown as { __components: unknown }).__components = { get view() { return view; }, look: () => look, at: () => at, get going() { return going > 0; } };
  const cards = new Map<string, Promise<ComponentCard>>();
  const cardOf = (id: string) => { let c = cards.get(id); if (!c) cards.set(id, c = read<ComponentCard>(`/components/${encodeURIComponent(id)}.json`)); return c; };
  const release = () => releases.find((r) => r.id === card?.release), people = releases.find((r) => r.peopleUrl);
  const partAt = (id?: string) => card?.parts.find((p) => p.id === id), partOn = (node?: string) => card?.parts.find((p) => p.node === node);
  const above = (p: CardPart): CardPart[] => { const q = partAt(p.parent); return q ? [...above(q), q] : []; };
  const hidden = () => (at.hidden ?? "").split(",").filter((id) => partAt(id)?.node), without = (id?: string) => hidden().filter((x) => x !== id && !id?.startsWith(x + "/")).join(",");
  /** Choosing a part: the rest fades, the cut goes through it, it is not hidden any more, and it is seen from the side the model is seen from. */
  const onto = (p?: CardPart): At => ({ part: p?.id, tab: at.tab === "parts" ? at.tab : undefined, fact: undefined, rest: undefined, cut: at.cut?.split(",")[0], hidden: without(p?.id), view: facing() });

  // ---- where it is seen from: `view` in the address is the side, or exactly where somebody's hand has put the camera
  const facing = () => at.view?.split(",").slice(0, 2).join(","), hand = () => view!.eye().map((n, i) => Number(n.toFixed(i < 2 ? 1 : 4))).join(",");
  /** As the address can say it: who opens it sees exactly this. */
  const here = (glide = false) => { const eye = hand(); view!.from(eye.split(",").map(Number), glide); return eye; };
  /** The camera has been moved already: the address says where to. */
  const seenFrom = (view?: string) => { put({ view }); framed = frame(); };
  /** The address for a camera that stays where it is while something else is chosen. */
  const held = () => !view?.placed || at.view?.split(",").length === 6 || !(at.cut || at.apart || (part && at.rest !== "shown")) ? at.view : here();

  // ---- the picture
  async function viewer() {
    if (view) return view;
    const { ComponentView } = await import("./component-view.ts");
    view ??= new ComponentView(canvas, {
      // one picked in the picture is in view already: what is round it stays as it is
      pick(node) { if (work || run || through || stage.dataset.state !== "ready") return; const p = card?.parts.find((q) => q.node === node); if (p !== part) set({ ...onto(p), tab: undefined, cut: at.cut, rest: !p ? undefined : part && at.rest !== "hidden" ? at.rest : "shown", view: held() }); },
      turned() { if (framed) seenFrom(here()); },
      hover(node, x, y) {
        const p = node && card?.parts.find((q) => q.node === node); tip.hidden = !p; if (!p) return;
        const r = stage.getBoundingClientRect(); tip.textContent = p.label; tip.style.transform = `translate(${Math.min(x - r.left + 14, r.width - tip.offsetWidth - 8)}px, ${Math.max(8, y - r.top - 34)}px)`;
      },
    });
    return view;
  }
  const show = (l: Look) => { look = l; view?.set(look); }, draw = (change: Partial<Look>) => show({ ...look, ...change });
  /** The model of a card, loaded once however much is chosen meanwhile. */
  async function load(c: ComponentCard): Promise<boolean> {
    const r = release(); canvas.hidden = !r; tools.replaceChildren(); move.hidden = true; note.replaceChildren(r ? h("p", null, "Loading the model.") : h("div", "cp-nomodel", h("strong", null, c.label), h("p", null, "No 3-D model of its own yet."))); if (!r) { view?.hide(); delete stage.dataset.state; return false; }
    stage.dataset.state = "loading";
    try {
      const v = await viewer(); v.partOf = (node) => { let o = v.placed?.objects.get(node) ?? null; while (o && !card!.parts.some((p) => p.node === o!.userData.id)) o = o.parent; return o?.userData.id as string | undefined; };
      if (!await v.show(r, () => card === c, c.root, sideOf(r), c.ways, boxOr(r, releases))) return false;
      note.replaceChildren(); return true;
    } catch (e) { if (card === c) { note.replaceChildren(h("p", null, "The model did not load. " + (e instanceof Error ? e.message : ""))); stage.dataset.state = "failed"; } return false; }
  }
  /** Where a part, or the whole, is seen from at first; taken apart, on the side where the parts come out. */
  const sideOn = (p?: CardPart): Side => p?.from ? sideAt(...p.from) : sideOf(release()!);
  const person = (on: boolean) => { if (on === beside) return; beside = on; void view!.person(on, people).catch(() => {}); };
  const cutOf = (): Look["cut"] => { const m = CUT.exec(at.cut ?? ""); if (!m) return undefined; const c = view!.cutAt(m[2] as Axis, part?.node); return { axis: c.axis, away: m[1] ? -1 : 1, at: m[3] ? Number(m[3]) : c.at }; };
  /** What a person moves here; a lever that a run reads is moved in the run. */
  const joints = () => card?.root ? [] : release()?.joints.filter((j) => !j.locked && typeof j.neutral === "number" && !(j.control && card!.simulation)) ?? [];
  /** Where the address puts each joint, or else where the page first shows it (`shown`), when that is not where it is stored. */
  const poseOf = () => Object.fromEntries(joints().flatMap((j) => at["set." + j.id] ? [[j.id, Number(at["set." + j.id]) as JointValue]] : j.shown !== undefined ? [[j.id, j.shown as JointValue]] : []));
  const standing = (): Values => { const now = withFollowers(view?.placed?.asset.manifest.joints ?? [], look.pose ?? {}); return Object.fromEntries(joints().map((j) => [j.id, Number(now[j.id] ?? j.neutral)])); };
  /** Joints moved: shown while a hand is on them; in the address when it lets go, or at once, and then the picture goes there. The camera stays. */
  const moveTo: Change = (values, how) => {
    // a setting makes the model another size: it is there at once, and seen whole again unless somebody has chosen from where
    const sets = joints().some((j) => j.setting && j.id in values); if (sets) draw({ pose: { ...look.pose, ...values } }); if (sets && how === "go") how = "rest";
    if (how === "live") { draw({ pose: { ...look.pose, ...values } }); return; }
    const from = standing(), all = new Map(joints().map((j) => [j.id, j])), ids = Object.keys(values), far = Math.max(...ids.map((id) => Math.abs(values[id]! - from[id]!) / (all.get(id)!.upper - all.get(id)!.lower)));
    say({ ...Object.fromEntries(ids.map((id) => ["set." + id, valueText(values[id]!, all.get(id)!)])), view: sets && !at.view ? undefined : here() }); drawMove();
    const there = standing(); if (how === "go") view?.play(GO_MS * far, (t) => draw({ pose: t === 1 ? poseOf() : { ...look.pose, ...Object.fromEntries(ids.map((id) => [id, from[id]! + (there[id]! - from[id]!) * t * t * (3 - 2 * t)])) } }));
  };
  /** The card over the picture: the joints that move the chosen part, its own or those of what leads them; with none chosen, or one that stands still, the parts that move. */
  function drawMove() {
    if (!view?.placed) return; const v = view, r = release()!, node = part?.node, all = joints().filter((j) => !j.setting), now = standing(), own = r.joints.filter((j) => !j.setting && r.members.find((m) => m.id === node)?.controls?.includes(j.id)), rows = [...new Set(own.flatMap((j) => leaders(j, r.joints)))].filter((j) => all.includes(j)), moved = rows.filter((j) => at["set." + j.id]);
    // a part picked here is seen among the rest, from where it is not hidden; one that is small, or hidden all round, with the rest faded, as anywhere
    const name = (p: CardPart) => { const a = partLink(p); a.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); const { turn, among } = v.handy(p.node!), there = to({ ...onto(p), ...(at.cut ? {} : { ...(turn ? { view: turn } : {}), rest: among ? "shown" : undefined }) }); if (FRAMED) location.replace(there); else location.hash = there; }; return a; };
    const hand: Change = (values, how) => { moveTo(values, how); if (how === "live") drawMove(); }, holds = (j: RoomJoint) => partOn(v.partOf(v.placed!.asset.manifest.joints.find((x) => x.id === j.id)!.child));
    move.hidden = !at.move; v.grab = at.move && rows.length ? holdPart(v, node!, rows.map((j) => j.id), standing, hand) : undefined; if (!at.move) return;
    refill(move, ...moveCard({ title: rows.length ? part!.label : "What moves", by: rows.length === 1 && !own.includes(rows[0]!) ? "Moved by: " + holds(rows[0]!)?.label : undefined, rows: rows.map((j) => moveRow(j, rows.length > 1 ? adjWords(j)[0]!.label : part!.label, now[j.id]!, moveTo)), names: [...new Set(all.map(holds))].flatMap((p) => p ? [name(p)] : []),
      back: rows.length ? () => set({ ...onto(), view: held() }) : undefined, built: moved.length ? () => set({ ...Object.fromEntries(moved.map((j) => ["set." + j.id, undefined])), view: here() }) : undefined, close: () => set({ move: undefined }) }));
  }
  /** Taken apart step by step, as far as the chosen part comes out, or all of it; and together again. */
  const steps = () => card?.ways?.length ?? 0;
  const stepName = (n: number) => { const w = card!.ways![Math.ceil(n) - 1]; return w ? `${Math.ceil(n)} of ${steps()}: ${card!.parts.find((p) => p.node === w.node)?.label ?? ""}` : "Together"; };
  const outAt = (n: number): Out => Object.fromEntries((card!.ways ?? []).map((w, i) => [w.node, clamp(n - i, 0, 1)]));
  /** In the address: the last part that is out, or all; so that it means the same when the model has got more parts. */
  const farOf = () => { const p = partAt(at.apart); return at.apart === "all" ? steps() : p && comesOut(card!, p)?.last || 0; }, farText = (n: number) => !n ? undefined : n === steps() ? "all" : card!.parts.find((p) => p.node === card!.ways![n - 1]!.node)?.id;
  // the part that is coming out, or the last that came, is lit; when all are out, none is: each shows its own material
  const spreadAt = (n: number): Partial<Look> => ({ out: n ? outAt(n) : undefined, lit: n && n < steps() ? [card!.ways![Math.ceil(n) - 1]!.node] : undefined });
  const apartTo = (n: number) => {
    apart = n; draw(spreadAt(n));
    const s = tools.querySelector<HTMLInputElement>(".cp-steps"), o = tools.querySelector("output"); if (s && document.activeElement !== s) s.value = String(n); if (o) o.textContent = stepName(n);
  };
  /** The step of the job that is open: its parts move once, then the picture stands still, and what went back on is seen closer.
   *  `moves` false: as it is when done. */
  function playStep(moves = true) {
    const w = work!, v = view!, { about, outs, poses, moving, from, settled } = lookAt(card!, w, 1), own = partsOf(card!, w).find((p) => p.from), side = own || !from ? sideOn(own) : from;
    const asked = covered(w, seen), cut = w.job.steps[w.at - 1]?.cut, t0 = (moves && moving) || asked ? 0 : 1;
    const stand = (t: number) => { const l = lookAt(card!, w, t).look; show(cut ? { ...l, cut: v.cutAt(undefined, about[0], side) } : l); if (t === 1 && settled && !at.view) v.fit(settled.nodes, settled.from ?? side, [settled.out]); };
    v.halt(); stand(t0); if (cut) v.face(look.cut!, about[0], side, poses, outs); else if (!(t0 === 1 && settled)) v.fit(about, side, outs, poses);
    if (t0 === 0 && !asked) v.play(moving * MOVE_MS, stand);
  }
  const replay = () => { seenFrom(); playStep(); };
  const walk = (by: number) => { const all = stepsOf(work!), i = all.indexOf(work!.at) + by; return i >= 0 && i < all.length ? next({ step: work!.job.steps[all[i]! - 1]?.id }) : undefined; };
  /** Another step, or another way of telling it: seen as the page frames it. */
  const next = (change: At) => to({ fact: undefined, view: undefined, ...change });
  /** The card stands beside the bar while there is room, so that it takes little of the picture, and else above it. */
  const besideBar = () => { const bar = tools.firstElementChild?.getBoundingClientRect(), s = stage.getBoundingClientRect(); if (bar) move.style.bottom = s.bottom - (bar.left - s.left > 336 ? bar.bottom : bar.top - 8) + "px"; }; new ResizeObserver(besideBar).observe(stage);
  /** The headset (headset-offer.ts): a button for each thing it can show, where the browser has one. */
  let headset: HeadsetOffer[] = [];
  void headsetOffers().then((all) => { headset = all; if (all.length && view?.placed && stage.dataset.state === "ready") drawTools(); });
  const headsetButtons = () => headset.map((o) => {
    const b = button(o.label, () => void o.show(() => view!.headsetHost()).catch((e) => {
      const said = h("p", null, "The headset could not show it. " + (e instanceof Error ? e.message : "")); note.replaceChildren(said); setTimeout(() => said.remove(), 6000);
    }), "cp-tool");
    b.title = o.title; return b;
  });
  const whole = () => { if (part?.node && at.rest === "shown") { view!.fit(part.node); seenFrom(here(true)); } else say({ view: work ? undefined : facing() }); };
  // what keys and a controller do to the view; one's own keys come before ours
  const EYE = eyeInHand(["ahead", "aside", "up", "turn", "tilt", "near", "faster", "show all"]), own = ownKeys(window); let mine = [...own.read(), ...SHIPPED], closes: (() => void) | undefined; own.heard(() => { mine = [...own.read(), ...SHIPPED]; });
  const setUp = () => { closes ??= openSetUp({ page: window, hand: () => EYE, called: "The view", besides: [{ does: "Set up controls", controls: ["?", "button menu"] }], own, names: deviceNames(window), mouse: { own: ownMouse(window), left: "turns" }, closesOn: "button menu", closed: () => { closes = undefined; } }); };
  const cog = () => { const b = button("", setUp, "cp-tool cp-square"); b.append(icon("settings")); b.title = "Set up controls: what every key and button does, and your devices. Key: ?"; b.setAttribute("aria-label", "Set up controls"); return b; };
  eyeWorks(window, { hand: () => EYE, sets: () => mine, steers: (at, seconds) => view?.steer(at, seconds), presses: whole, opens: setUp, isHere: (e) => !!view?.placed && !canvas.hidden && stage.dataset.state === "ready" && !(e?.target instanceof Node && panel.contains(e.target)) });
  function drawTools() {
    const v = view!, lift = () => { const foot = stage.getBoundingClientRect().bottom - tools.firstElementChild!.getBoundingClientRect().top; v.above(foot); besideBar(); }; move.hidden = true; v.grab = undefined;
    if (through) { tools.replaceChildren(); v.above(0); return; }
    if (run) { refill(tools, h("div", "cp-bar", ...run.bar, cog())); lift(); return; }
    const press = (label: string, on: boolean, run: () => void, title?: string) => { const b = button(label, run, "cp-tool"); b.setAttribute("aria-pressed", String(on)); if (title) b.title = title; return b; };
    // a part chosen among all the rest is framed with it; nearer than that is somebody's own view
    const fit = button("", whole, "cp-tool cp-square"); fit.append(icon("fit")); fit.title = work ? "Show what the step is about" : part ? "Show the part closer" : "Show all of it"; fit.setAttribute("aria-label", fit.title);
    if (work?.job.begin) { const a = h("a", "cp-tool cp-main", "Drive it"); a.href = next({ briefing: undefined }); refill(tools, h("div", "cp-bar", a, fit, ...headsetButtons(), cog())); lift(); return; }
    if (work) {
      const all = stepsOf(work), go = (label: string, by: number, main = false) => { const b = press(label, false, () => { const there = walk(by); if (there) location.hash = there; }); b.removeAttribute("aria-pressed"); if (!walk(by)) b.setAttribute("aria-disabled", "true"); if (main) b.classList.add("cp-main"); return b; };
      const again = press("Again", false, replay, "Show the movement of this step again"); again.removeAttribute("aria-pressed"); again.disabled = !lookAt(card!, work, 1).moving || covered(work, seen);
      refill(tools, h("div", "cp-bar", go("Back", -1), h("output", "cp-count", `${all.indexOf(work.at)} of ${all.length - 1}`), go("Next", 1, true), again, fit, ...headsetButtons(), cog())); lift(); return;
    }
    const cut = look.cut, cutAs = (axis?: Axis) => set({ cut: cutText(v.cutAt(axis, part?.node), false), apart: undefined, view: undefined });
    const row = h("div", "cp-bar", joints().some((j) => !j.setting) && !farOf() ? press("Move", !!at.move, () => set({ move: at.move ? undefined : "yes" }), "Open, turn or lift what moves; the chosen part can be dragged as well") : null, press("Cut open", !!cut, () => cut ? set({ cut: undefined, view: undefined }) : cutAs()));
    if (cut) {
      const slide = h("input"); slide.type = "range"; slide.min = "0"; slide.max = "1"; slide.step = ".002"; slide.value = String(cut.away > 0 ? 1 - cut.at : cut.at); slide.setAttribute("aria-label", "Where it is cut");
      slide.oninput = () => draw({ cut: { ...look.cut!, at: cut.away > 0 ? 1 - Number(slide.value) : Number(slide.value) } }); slide.onchange = () => say({ cut: cutText(look.cut!) });
      const way = (label: string, axis: Axis) => press(label, cut.axis === axis, () => cutAs(axis), `Cut across: ${label.toLowerCase()}`);
      row.append(slide, h("span", "cp-ways", way("Front", "x"), way("Side", "y"), way("Top", "z")));
    }
    if (steps() && (!part || comesOut(card!, part))) {
      row.append(press("Take apart", !!farOf(), () => set(farOf() ? { apart: undefined, view: facing() } : { cut: undefined, move: undefined, apart: farText(part && comesOut(card!, part)?.last || steps()), view: facing() }), "One part after the other, in the order they come off"));
      if (farOf()) {
        const slide = h("input", "cp-steps"), out = h("output", "cp-step", stepName(apart)); slide.type = "range"; slide.min = "0"; slide.max = String(steps()); slide.step = ".02"; slide.value = String(apart); slide.setAttribute("aria-label", "How far it is taken apart");
        slide.oninput = () => { v.halt(); apartTo(Number(slide.value)); slide.setAttribute("aria-valuetext", out.textContent!); };
        // at rest between two steps it goes on to the nearer one
        slide.onchange = () => { const n = Math.round(Number(slide.value)); apartTo(n); slide.value = String(n); if (n) say({ apart: farText(n) }); else set({ apart: undefined }); };
        row.append(slide, out);
      }
    }
    if (people && !farOf()) row.append(press("Person", stands(), () => set({ person: stands() ? "no" : "yes" }), "Somebody of average height beside it, for its size"));
    row.append(fit, ...headsetButtons()); const off = hidden().length;
    if (off) row.append(press(`Show ${off} hidden`, false, () => set({ hidden: undefined })));
    row.append(cog()); refill(tools, row); lift(); drawMove();
  }
  const tall = () => { const r = release(); if (!r || card!.root) return false; const most = Math.max(r.height ?? 0, r.footprint.max[0] - r.footprint.min[0], r.footprint.max[1] - r.footprint.min[1]); return most > TALL || most < SMALL && r.kind === "equipment" && !r.layer; }, stands = () => at.person ? at.person === "yes" : tall();
  /** What the camera is turned to, in words: it moves when they change, and only then. */
  const frame = () => JSON.stringify([at.view, ...(through ? [through.id, at.below, at.who] : run ? ["run"] : work ? [work.job.id, work.at, work.briefing] : ["", at.rest === "shown" ? "" : part?.id, at.cut, at.apart, stands(), poseOf()])]);
  /** The picture as the address says. When the component has just been opened it stands there at once, and nothing plays. `redraw`: the tools
   *  under it too. */
  function picture(redraw = true) {
    const v = view, r = release(); if (!v?.placed || !r || !ready) return;
    const was = framed, cold = !was, moved = was !== (framed = frame()), node = part?.node, eye = at.view?.split(",").map(Number), side = eye ? sideAt(eye[0]!, eye[1]!) : at.apart && !at.cut && !part ? outSide(card!.ways ?? [], sideOf(r)) : sideOn(at.rest === "shown" ? undefined : part);
    if (through) {
      apart = 0; beside = undefined; const w = through, ways = (card!.ways ?? []).map((x) => x.node); if (moved) v.halt();
      show({ ...PLAIN, hidden: w.opening ? ways.slice(0, Math.max(0, ways.indexOf(w.node))) : [], faint: w.opening ? [w.opening.node] : [] }); if (redraw) { drawTools(); reaching!.draw(); }
      const a = place(w, stood!.place).turn; if (moved) v.fit(w.opening && [w.node, w.opening.node], eye ? side : v.clearest([-1.05, 1.05, -.5, .5].map((k): Side => [Math.cos(a + k), .34, -Math.sin(a + k)]), w.points));
    } else if (run) {
      if (!moved) return; apart = 0; person(stands()); v.halt(); const cut = moving.length ? v.cutAt(undefined, undefined, side) : undefined; show({ ...PLAIN, cut, whole: moving, lit: look.lit, marks: look.marks }); run.stand(); if (redraw) drawTools(); if (cut) v.face(cut, undefined, side); else v.fit(undefined, side);
    } else if (work) {
      apart = 0; person(stands() && !work.at); if (redraw) drawTools(); if (!moved) return;
      const [, job, n] = JSON.parse(was || "[null,null,0]") as [unknown, string, number]; playStep(!cold && !eye && !(job === work.job.id && n > work.at));
    } else {
      const cut = cutOf(), far = cut ? 0 : farOf(), subject = at.rest === "shown" ? undefined : node; if (moved) v.halt(); person(stands() && !far);      // among what has come out somebody would only stand in the way
      if (cut || cold) apart = far; show({ ...PLAIN, part: node, rest: (at.rest ?? (node ? "faded" : "shown")) as Look["rest"], hidden: hidden().map((id) => partAt(id)!.node!), cut, whole: cut ? card?.whole : undefined, pose: poseOf(), ...spreadAt(apart) }); if (redraw) drawTools(); if (!moved) return;
      if (cut && !eye) v.face(cut, node, side); else v.fit(subject, side, far && subject ? [{}, outAt(far)] : [outAt(far)]);
      if (far !== apart) { const from = apart; v.play(far > from ? (far - from) * STEP_MS : Math.min(BACK_MS, (from - far) * STEP_MS), (t) => apartTo(t === 1 ? far : from + (far - from) * t)); }
    }
    if (eye?.length === 6) v.from(eye); if (cold) v.halt();
  }

  // ---- the panel
  /** What every panel is: where it stands, a title, what is told. Told again about the same, it stays where the reader has moved it. */
  function tell(key: unknown[], title: string, ups: [string, () => At][], head: (Node | undefined)[], body: Node[], o: { cls?: string; tabs?: Node; foot?: string; name?: string } = {}) {
    const name = [card?.id, ...key].join("|"), same = inside.dataset.shows === name, top = inside.querySelector(".cp-scroll")?.scrollTop ?? 0, crumbs = h("nav", "cp-crumbs", ...ups.map(([label, where]) => link(label, () => hrefOf(where())))), scroll = h("div", "cp-scroll " + (o.cls ?? ""), ...body); crumbs.setAttribute("aria-label", "Where you are");
    refill(inside, h("header", "cp-head", ups.length ? crumbs : null, h("div", "cp-title", h("h1", null, title), copy), gone ? lost() : null, ...head), ...(o.tabs ? [o.tabs] : []), scroll, ...(o.foot ? [h("p", "cp-foot", o.foot)] : [])); inside.dataset.shows = name;
    // what is chosen is in sight; a list that is still there moves no further than that takes
    const chosen = hrefOf({ part: at.part, fact: at.fact }); if (same) scroll.scrollTop = top; if (!same || inside.dataset.chosen !== chosen) scroll.querySelector(".cp-fact[open], .cp-tree [aria-current]")?.scrollIntoView({ block: same ? "nearest" : "center" }); inside.dataset.chosen = chosen;
    words = [...new Set([o.name ?? title, title, ...(card ? [card.label] : []), "Synergon"])]; entitle(); return { scroll, same };
  }
  const lost = () => { const p = h("p", "cp-gone", `The ${gone} in this link is no longer here.`); p.setAttribute("role", "status"); return p; };
  const facts = () => (at.tab === "connections" ? card : part ?? card)?.facts ?? [], opened = () => (at.fact ?? "").split(",").filter((name) => facts().some((f) => f.name === name));
  /** The narrowest thing first: a program may take it for the name of the link. */
  const entitle = () => { const f = facts().find((x) => x.name === opened().at(-1)); document.title = [...(f ? [f.label] : []), ...words].join(" · "); };
  const ALL: [string, () => At] = ["All components", () => ({})], home = (tab?: string): [string, () => At][] => [ALL, [card!.label, () => ({ id: at.id, tab })]];
  const links = (names: unknown[]) => {
    const found = names.map((n) => card!.parts.find((p) => p.id === n || (p.parent === part?.parent && p.id.split("/").at(-1) === n)));
    return found.every((p) => p) ? h("span", "cp-links", ...found.map((p) => partLink(p!))) : undefined;
  };
  const partLink = (p: CardPart) => link(p.label, () => to(onto(p)), "cp-link");
  const factRow = (f: Fact): HTMLElement => {
    const row = factOf(f); row.dataset.fact = f.name; row.open = opened().includes(f.name); row.ontoggle = () => { const others = opened().filter((x) => x !== f.name); if (row.open === (others.length === opened().length)) say({ fact: [...others, ...(row.open ? [f.name] : [])].join(",") });
      for (const twin of inside.querySelectorAll<HTMLDetailsElement>(`[data-fact="${CSS.escape(f.name)}"]`)) twin.open = row.open; }; return row;      // a fact of two connections is one fact
  };
  /** "[2] 31 inches": the key leads to the source of that number in the list beside the fact. */
  const keyed = (text: string, f: Fact) => {
    const all = ([card!, ...card!.parts].find((x) => x.facts.includes(f))?.facts.find((x) => x.name === "sources")?.value ?? []) as unknown[];
    return text.split(/(\[\d+\])/).map((x) => { const href = /^\[\d+\]$/.test(x) && /https:\/\/[^\s,]+/.exec(String(all[Number(x.slice(1, -1)) - 1]))?.[0]; return href ? away(x, href) : x; });
  };
  function factOf(f: Fact): HTMLDetailsElement {
    const known = f.known ? KNOWN[f.known] ?? { word: f.known, means: "", tone: "weak" as const } : undefined, text = quantity(f), vs = [f.value].flat();
    // what was read, each with its address: how it is known is no question here
    const sources = vs.length > 0 && vs.every((v) => typeof v === "string" && v.includes("https://"));
    const numbers = isCurve(f), list = !text && Array.isArray(f.value) && links(f.value);
    const lines = !sources && !text && !numbers && !list && vs.length > 1 && vs.some((v) => String(v).includes(" ")) ? h("span", "cp-lines", ...vs.map((v) => h("span", null, String(v)))) : undefined;
    const words = sources ? String(vs.length) : !text && !numbers && !list && f.value !== undefined ? vs.map((v) => v === true ? "Yes" : v === false ? "No" : String(v)).join(", ") : undefined;
    const row = h("details", "cp-fact" + (words && words.length > 26 ? " cp-long" : ""), h("summary", null, h("span", "cp-name", f.label),
      h("span", "cp-value" + (f.value === undefined ? " cp-unset" : ""), f.fault ? "Not usable" : f.each ? "Set by each plant" : f.value === undefined ? "Not known" : text ?? (numbers ? curve(vs as number[]) : list || lines || words || "")),
      known && !sources && h("span", "cp-known cp-" + known.tone, (words || list) && f.known === "assumed" ? "Our judgement" : known.word)));
    const body = h("div", "cp-why");
    if (f.fault) body.append(h("p", null, f.fault));
    if (f.value === undefined) body.append(h("p", null, f.each ? "A plant that uses it states its own value" + (f.unit ? `, in ${f.unit}.` : ".") : "It is needed, and no public source gives it."));
    if (sources) body.append(...vs.map((v) => h("p", null, ...linked(String(v))))); else if (f.evidence) body.append(h("p", null, ...keyed(f.evidence, f))); else if (known) body.append(h("p", null, known.means));
    for (const s of spread(f)) body.append(h("p", null, s));
    if (numbers) body.append(h("p", "cp-fine", (vs as number[]).map((v) => Number(v.toPrecision(3))).join(", ") + (f.unit ? " " + f.unit : "")));
    row.append(body); return row;
  }
  /** The first facts stated are the main ones; a long list folds the rest away. */
  function factList(facts: readonly Fact[]): Node[] {
    const all = sorted(facts), main = all.length > MAIN + 2 ? all.slice(0, MAIN) : all, more = all.slice(main.length), out: Node[] = main.length ? [h("div", "cp-facts", ...main.map(factRow))] : [];
    if (more.length) { const fold = h("details", "cp-fold", h("summary", null, `${more.length} more facts`), h("div", "cp-facts", ...more.map(factRow))); fold.open = moreOpen || more.some((f) => opened().includes(f.name)); fold.ontoggle = () => { moreOpen = fold.open; }; out.push(fold); }
    return out;
  }
  function adjusters(): Node[] {
    const sets = joints().filter((j) => j.setting), all = joints().filter((j) => !j.setting), size = sets.length ? [h("h2", "cp-head2", "Settings"), h("div", "cp-adjust cp-rows", ...sets.map((j) => settingRow(j, upper((j.label ?? j.id).split(": ").at(-1)!), Number(poseOf()[j.id] ?? j.neutral), moveTo)))] : []; if (!all.length) return size;
    // "Seat position: height" stands under "Seat position"
    const words = (j: RoomJoint) => { const [section, name] = (j.label ?? j.id).split(": ") as [string, string?]; return name ? { section: section === "Other" ? "" : section, name: upper(name) } : { section: "", name: upper(section) }; };
    const sections = [...new Set(all.map((j) => words(j).section))];
    return [...size, h("h2", "cp-head2", "Adjustments"), ...sections.map((section) => h("div", "cp-adjust cp-rows", section ? h("h3", null, section) : null, ...all.filter((j) => words(j).section === section).map((j) => moveRow(j, words(j).name, Number(poseOf()[j.id] ?? j.neutral), moveTo))))];
  }
  function tree(parent?: string): HTMLElement {
    return h("ul", "cp-tree", ...card!.parts.filter((p) => p.parent === parent).map((p) => {
      const row = h("li", null, partLink(p)); if (p === part) row.firstElementChild!.setAttribute("aria-current", "true");
      if (hidden().includes(p.id)) row.classList.add("cp-off");
      if (card!.parts.some((q) => q.parent === p.id)) row.append(tree(p.id)); return row;
    }));
  }
  function body(tab: string): Node[] {
    const c = card!, item = (href: string, label: string, small: string) => { const a = h("a", "cp-item", h("span", null, h("strong", null, label), h("small", null, small))); a.href = href; return a; };
    if (tab === "parts") return [tree()];
    if (tab === "jobs") return [h("div", "cp-joblist", ...(c.jobs ?? []).flatMap((j) => [item(hrefOf({ id: c.id, job: j.id }), j.label, summary(j)), ...(j.brief ? [item(hrefOf({ id: c.id, job: j.id, briefing: "yes" }), BRIEF, "One page for whoever knows the work")] : [])]), ...(c.work ? [h("h2", "cp-head2", "Can people see and reach it?"), ...c.work.map((w) => item(hrefOf({ id: c.id, reach: w.id }), w.label, brief(w)))] : []))];
    if (tab === "connections") return [h("div", "cp-ports", ...c.ports.map((p) => h("section", null, h("h3", null, p.label), h("p", "cp-fine", { in: "Into the component", out: "Out of the component", both: "Both ways" }[p.dir] ?? p.dir),
      h("div", "cp-facts", ...p.facts.flatMap((n) => c.facts.filter((f) => f.name === n)).map(factRow)))))];
    if (part) { const facts = factList(part.facts); return facts.length ? facts : [h("p", "cp-none", "Nothing is stated about this part yet.")]; }
    // where a person sets its size, that line and the facts are those of the model as it is stored
    const sets = joints().some((j) => j.setting), size = c.size && h("p", "cp-size", `${sets ? "What follows, and the run, are of the model as stored" : "As drawn"}: ${c.size.slice(0, 2).map((v) => v.toFixed(2)).join(" × ")} m, ${c.size[2].toFixed(2)} m high`);
    return [...(size && !sets ? [size] : []), ...adjusters(), ...(size && sets ? [size] : []), ...factList(c.facts), ...(c.plants ?? []).flatMap((x) => inPlant(x, c.facts))];
  }
  /** What it is in one of Leitbild's plants: which of its parts, and the numbers both state: those that differ side by side, the others by name. */
  function inPlant(plant: NonNullable<ComponentCard["plants"]>[number], facts: ComponentCard["facts"]): Node[] {
    const both = plant.values.flatMap((v) => { const f = facts.find((x) => x.name === v.fact); return f ? [{ ...v, f }] : []; }), same = both.filter((v) => !v.why).map((v) => v.f.label.replace(/^[A-Z](?![A-Z0-9])/, (x) => x.toLowerCase()));
    const rows = both.filter((v) => v.why).map(({ f, plant, why }) => h("section", null, h("p", "cp-pair", h("span", "cp-name", f.label), h("span", "cp-value", quantity({ value: plant, unit: f.unit }) ?? "")), h("p", "cp-fine", `Here ${quantity(f)}. ${why}`)));
    if (same.length) rows.push(h("p", "cp-fine", `The same in both, within 3 %: ${same.join("; ")}.`));
    return [h("h2", "cp-head2", `In Leitbild’s plant${plant.title ? ` ${plant.title}` : ""}`), h("div", "cp-plant", ...[plant.name, plant.note].filter((x) => x).map((x) => h("p", "cp-about", x!)), ...rows)];
  }
  /** What can be told about what is chosen. */
  const tabsOf = () => { const c = card!, p = part; return ([["facts", "Facts", true], ["parts", "Parts", c.parts.length], ["connections", "Connections", c.ports.length], ["jobs", "Jobs", !p && (c.jobs?.length || c.work?.length)], ["run", "Run", !p && c.simulation]] as const).filter((t) => t[2]); };
  function drawCard() {
    const c = card!, p = part, has = tabsOf(), tab = at.tab ?? "facts", head: Node[] = [], fine = (...x: (Node | string)[]) => head.push(h("p", "cp-fine", ...x));
    if (p?.node && release()) {
      const now = at.rest ?? "faded", off = hidden().includes(p.id), rest = (label: string, value: Look["rest"]) => { const b = button(label, () => set({ rest: value === "faded" ? undefined : value, view: facing() })); b.setAttribute("aria-pressed", String(now === value)); return b; };
      const hide = button(off ? "Show it" : "Hide it", () => set(off ? { hidden: without(p.id) } : { hidden: [...hidden(), p.id].join(","), rest: "shown", view: held() }), "cp-quiet"); hide.dataset.key = "hide";
      head.push(h("div", "cp-part", h("span", "cp-ways", rest("With the rest", "shown"), rest("Rest faded", "faded"), rest("Alone", "hidden")), hide));
    }
    const other = p?.type && list.find((x) => x.id === p.type); if (other) fine("The same component on its own: ", link(other.label, hrefOf({ id: other.id })));
    if (!p && c.within?.length) fine("Part of: ", ...c.within.flatMap((w, i) => [i ? ", " : "", link(w.label, hrefOf({ id: w.id, part: w.part }))]));
    const about = p ? p.about : c.about; if (about) head.push(h("p", "cp-about", about));
    if (!p && c.scene) fine("With everything in it: ", (() => { const a = link("Open the scene ↗", sceneOf(c.scene), "cp-out"); a.target = "_blank"; a.rel = "noopener"; return a; })());
    if (!p && c.runs) fine("At work in: ", ...c.runs.map((r) => { const a = link(r.label + " ↗", r.href, "cp-out"); a.target = "_blank"; a.rel = "noopener"; return a; }));
    tell([tab === "parts" ? "" : p?.id, tab], p?.label ?? c.label, [ALL, ...(p ? [undefined, ...above(p)].map((q): [string, () => At] => [q?.label ?? c.label, () => ({ ...at, ...onto(q) })]) : [])], head, body(tab),
      { name: tab === "facts" ? undefined : has.find((t) => t[0] === tab)?.[1], tabs: h("nav", "cp-tabs", ...has.map(([id, label]) => { const a = link(label, () => id === "run" ? hrefOf({ id: c.id, tab: id }) : to({ tab: id === "facts" ? undefined : id, fact: undefined })); if (id === tab) a.setAttribute("aria-current", "page"); return a; })) });
  }
  function drawJob() {
    const w = work!, [ways, steps] = jobPanel(card!, w, next, (f) => factRow(f), seen, () => { drawJob(); drawTools(); if (!covered(w, seen)) replay(); });
    const { scroll, same } = tell([card!.id, w.job.id, w.briefing], w.job.label, home("jobs"), [ways], [steps!, h("p", "cp-foot cp-after", w.job.note)], { cls: "cp-jobscroll", foot: w.job.note, name: w.job.steps[w.at - 1]?.do });
    // the open step always stands in the same place; another redraw leaves it where the reader has moved it
    const open = scroll.querySelector<HTMLElement>(".cp-open"), step = String(w.at); if (open && (!same || inside.dataset.step !== step)) scroll.scrollTop = Math.max(0, open.offsetTop - 8); inside.dataset.step = step;
  }
  /** The simulation: the model cut open, what moves left whole inside it; what a reading is about is lit, what is past a limit marked. */
  const nodes = (places: readonly string[]) => places.flatMap((x) => { const [id, made] = x.split(":"), node = partAt(id)?.node; return node ? [made ? `${node}:${made}` : node] : []; }); let moving: string[] = [];
  function openRun(sim: Simulation, job?: Job) {
    const driven = card!.jobs?.filter((j) => j.begin) ?? [], after = job && driven[driven.indexOf(job) + 1], lesson = job && new Lesson(job, card!, sim, hrefOf({ id: at.id, tab: "jobs" }), after && hrefOf({ id: at.id, job: after.id }));
    let marked = "{}"; framed &&= "[]"; moving = [...nodes((sim.turns ?? []).flatMap((t) => t.parts)), ...Object.values(card!.simulation!.joints ?? {}).map((j) => j.node)]; look = PLAIN;
    run = startRun(card!, sim, job ? { start: job.begin, eye: at.eye ?? job.view } : at, { stage, release: release(), box: () => boxOr(release()!, releases), lesson, row: factOf, note: job ? (c) => { if ("eye" in c) put({ eye: c.eye }); } : put, light: (parts) => draw({ lit: nodes(parts) }), warm: (parts) => view?.warmed(Object.fromEntries(Object.entries(parts).flatMap(([id, k]) => nodes([id]).map((n) => [n, k])))), move: (joints, angles) => view?.pose(joints, Object.fromEntries(Object.entries(angles).flatMap(([id, a]) => nodes([id]).map((n) => [n, a])))),
      mark: (parts) => { const now = JSON.stringify(parts); if (now === marked) return; marked = now; draw({ marks: Object.fromEntries(Object.entries(parts).flatMap(([id, grave]) => nodes([id]).map((n) => [n, grave]))) }); } });
    if (lesson) { tell([job.id, "drive"], job.label, home("jobs"), [h("p", "cp-about", job.about)], [lesson.panel()], { cls: "cp-jobscroll", foot: `${job.note} ${run.note}` }); return; }
    tell(["run"], sim.label, home(), run.head, run.body, { cls: "cp-jobscroll cp-run", foot: run.note }); if (run.aside) stage.append(run.aside);
  }
  /** Who can see and reach a piece of work, through an opening or in the open: a person stands there, what comes out before it is gone, and the
   *  wall of an opening is an outline, for the work is behind it. */
  function openReach(w: ManifestWork) {
    reaching = startReach(card!.work!, w, at, next, (change) => { put(change); if (reaching) picture(false); }, (s) => { stood = s; if (view?.placed && ready) void view.person(true, people, { work: w, k: s.place, feet: s.feet, edge: s.edge, sex: s.body.sex, shape: s.body.shape, points: s.points }).catch(() => {}); }); stage.append(reaching.aside);
    tell(["reach", w.id], "See and reach", [...home("jobs"), ...(work ? [[work.job.label, () => ({ ...at, reach: undefined, who: undefined, below: undefined, view: undefined })] as [string, () => At]] : [])], reaching.head, reaching.body, { cls: "cp-jobscroll cp-reach", foot: reaching.note, name: w.label });
  }
  /** The gallery: every component that has a model of its own, by its picture; a part of one that has a page too is found by searching. It takes the whole page, and stands where it was left when somebody comes back. */
  function drawList() {
    const search = h("input", "cp-search"); search.type = "search"; search.placeholder = "Find a component"; search.setAttribute("aria-label", "Find a component"); search.value = find;
    const rows = h("div", "cp-list"), all = list.filter((x) => x.model), whole = all.filter((x) => !x.in), of = (from: string) => all.filter((x) => x.from === from).length;
    const tile = (x: CardList[number]) => {
      const img = h("img"); img.alt = ""; img.width = 640; img.height = 480; img.loading = "lazy"; img.decoding = "async"; if (x.picture) img.src = "/components/" + x.picture;
      const a = h("a", "cp-tile", h("span", "cp-shot", x.picture ? img : icon("cube")), h("strong", null, x.label), x.in ? h("small", null, `Part of: ${x.in}`) : x.parts ? h("small", null, x.parts === 1 ? "1 part" : `${x.parts} parts`) : null); a.href = hrefOf({ id: x.id }); return a;
    };
    const fill = () => {
      const q = find.trim().toLowerCase(), hits = (q ? all : whole).filter((x) => (x.label + " " + x.from).toLowerCase().includes(q));
      // the largest group first; those of a single component share a row
      rows.replaceChildren(...[...new Set(hits.map((x) => x.from))].sort((a, b) => of(b) - of(a) || a.localeCompare(b)).map((from) => h("section", "cp-group", h("h2", "cp-head2", from), ...hits.filter((x) => x.from === from).map(tile))), ...(hits.length ? [] : [h("p", "cp-none", "No component has that name.")]));
    };
    search.oninput = () => { find = search.value; fill(); }; fill(); const { scroll } = tell(["list"], "Components", [], [search], [rows]); scroll.scrollTop = left;
  }

  /** The same address without what is not there (any more): for a part the one it was in, for a number out of range the nearest, for anything
   *  else what is usual. */
  function real(): At {
    const c = card!, one = <T,>(name: string, found: T | undefined): T | undefined => { if (at[name] && !found) gone ||= GONE[name] ?? name; return found; }, named = <T extends { id: string }>(name: string, all: readonly T[] = []) => one(name, all.find((x) => x.id === at[name]));
    const job = named("job", c.jobs), reach = named("reach", c.work); let id = at.part; while (id && !partAt(id)) id = id.split("/").slice(0, -1).join("/"); if (id !== at.part) gone ||= "part"; part = job || reach ? undefined : partAt(id);
    const step = named("step", job?.begin ? [] : job?.steps), tabs = tabsOf().map(([x]) => ({ id: x })), tab = job || reach ? undefined : at.job || at.reach ? tabs.find((x) => x.id === "jobs") : named("tab", tabs), cut = CUT.test(at.cut ?? ""), turned = at.view?.split(",").map(Number) ?? [];
    // what is set on the furniture; a simulation looks after its own
    const all = joints(), held = Object.keys(at).filter((k) => k.startsWith("set.") && tab?.id !== "run").map((k) => { const j = all.find((x) => "set." + x.id === k), n = Number(at[k]); return [k, j && Number.isFinite(n) ? String(clamp(n, j.lower, j.upper)) : undefined]; });
    return { ...at, ...Object.fromEntries(held),
      part: part?.id,
      tab: tab?.id === "facts" ? undefined : tab?.id,
      fact: one("fact", opened().join(",") || undefined),
      job: job?.id, step: step?.id, briefing: (!job?.begin || job.brief) && job && at.briefing, reach: reach?.id,
      rest: part && ["shown", "hidden"].includes(at.rest ?? "") ? at.rest : undefined,
      hidden: one("hidden", hidden().join(",") || undefined) && (at.rest === "hidden" ? without(part?.id) : hidden().join(",")),      // alone, and hidden: nothing would be left
      cut: cut ? at.cut : undefined,
      apart: cut ? undefined : one("apart", farOf() ? at.apart : undefined),
      move: at.move && !job && !reach && tab?.id !== "run" && (cut || !farOf()) && all.length ? "yes" : undefined,
      person: at.person === (tall() ? "no" : "yes") ? at.person : undefined,
      view: [2, 6].includes(turned.length) && turned.every(Number.isFinite) ? at.view : undefined };
  }
  /** Shows what the address says. `going`: on its way there; the panel may still be that of the address before. */
  async function go() { going++; try { await follow(); } finally { going--; } }
  async function follow() {
    if (card?.id !== at.id) delete stage.dataset.state; const mine = ++turn, next = list.some((x) => x.id === at.id) ? await cardOf(at.id!) : undefined; if (mine !== turn) return;
    run?.stop(); run?.aside?.remove(); reaching?.aside.remove(); run = reaching = undefined; gone = "";
    if (card !== next || !next) { view?.halt(); card = next; look = PLAIN; apart = 0; framed = ""; beside = undefined; ready = undefined; }
    // where the gallery stands is read as it is left: a scroll event may come when it is gone
    if (shell.classList.contains("cp-all")) left = inside.querySelector(".cp-scroll")?.scrollTop ?? 0; shell.classList.toggle("cp-all", !card && !FRAMED);
    if (!card) {
      part = work = through = undefined; gone = at.id ? "component" : ""; if (gone) { at = {}; write(); } view?.hide(); canvas.hidden = true; delete stage.dataset.state; tools.replaceChildren(); move.hidden = true; note.replaceChildren(FRAMED ? h("p", null, "This component is not here (any more).") : ""); drawList(); return;
    }
    at = real(); if (gone) write(); else if (hrefOf(at) !== location.hash) put({});
    // what stands in it is a scene: in a frame that is what is asked for
    if (FRAMED && card.scene) { location.replace(sceneOf(card.scene)); return; }
    if (FRAMED) caption.replaceChildren(...(part ? [h("strong", null, part.label), ...(part.about ? [h("p", null, part.about)] : [])] : []));
    const job = work?.job; work = workAt(card, at); through = card.work?.find((w) => w.id === at.reach); if (job !== work?.job) seen = new Set();
    const driven = work?.job.begin ? work.job : undefined, sim = at.tab === "run" || driven ? (await SIMULATIONS[card.id]!.load()).simulation : undefined; if (mine !== turn) return;
    if (through) openReach(through); else if (sim && driven && work!.briefing) tell([driven.id, "brief"], BRIEF, home("jobs"), [h("p", "cp-about", driven.about)], new Lesson(driven, card, sim, "").brief(factOf), { cls: "cp-jobscroll", foot: driven.note }); else if (sim) openRun(sim, driven); else if (work) drawJob(); else drawCard();
    const yard = (run as Running | undefined)?.ready; if (yard) {      // a machine that is steered: it stands in a yard of its own, and the model alone is put away
      view?.hide(); ready = beside = undefined; framed = ""; canvas.hidden = move.hidden = true; stage.dataset.state = "loading"; tools.replaceChildren(); note.replaceChildren(h("p", null, "Loading the model."));
      try { await yard; } catch (e) { if (mine === turn) { note.replaceChildren(h("p", null, "The place it moves in did not open. " + (e instanceof Error ? e.message : ""))); stage.dataset.state = "failed"; } return; }
      if (mine === turn) { note.replaceChildren(); stage.dataset.state = "ready"; } return;
    }
    if (!await (ready ??= load(card)) || mine !== turn) return;
    picture(); stage.dataset.state = "ready";
  }
  // what is pressed next goes on from what is shown, and Back from where it leads
  addEventListener("click", () => { if (later) write(); }, true); addEventListener("popstate", () => clearTimeout(later));
  addEventListener("hashchange", () => { clearTimeout(later); at = readAt(location.hash); void go(); });
  addEventListener("keydown", (e) => { if ((e as KeyboardEvent).key !== "Escape") return; if (part && card?.id === at.id) set({ ...onto(), view: held() }); else if (FRAMED) toFrame("leave"); });
  await go(); if (FRAMED && !card?.scene) toFrame("ready");
}

/** A curve's values as a small line. */
function curve(vs: number[]): SVGSVGElement {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), line = document.createElementNS(NS, "polyline"), lo = Math.min(...vs), hi = Math.max(...vs);
  svg.setAttribute("viewBox", "0 0 72 20"); svg.setAttribute("class", "cp-curve"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", `${vs.length} values`);
  line.setAttribute("points", vs.map((v, i) => `${(1 + i / (vs.length - 1) * 70).toFixed(1)},${(18 - (v - lo) / (hi - lo || 1) * 16).toFixed(1)}`).join(" ")); svg.append(line); return svg;
}
