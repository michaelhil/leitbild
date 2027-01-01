// Live content on a scene's screens: which page or app view each screen shows (`scene.content`, beside
// `lighting`). Lenient scene, strict commands: a malformed stored block only makes its screens wait
// (`contentShapeOk`); a command's block is checked strictly (`validateContent`). Everything here is pure and runs
// unchanged in the server and the viewer.
import { Refusal } from "./schema.ts";
import { LOOPBACK } from "./loopback.ts";

/** The feature's constants, in one place for the server (the viewer's own are at the top of its frame layer). */
export const LIVE = {
  maxUrl: 2048, keyLength: 10,
  layoutWidth: 1280,              // CSS px of every frame's layout, at the screen's aspect
  readyTimeoutMs: 30_000, loadTimeoutMs: 20_000, hiddenTabMs: 120_000,
  quietMs: 2_000,                 // a shown page that says waiting keeps its picture this long, then gets the Reconnecting… plate
  seenEveryMs: 1_000, seenTtlMs: 60_000, facingUpLimit: 0.7, areaClass: 0.8, flatDepth: 0.002,
  maxContentBytes: 64 * 1024,     // JSON of one scene's content block
  maxLabel: 200,                  // characters of a source label
  maxReportBytes: 16 * 1024,      // body of one viewer report (POST .../seen)
  seenPublicPerMinute: 120,       // viewer reports a visitor may send to the public server per minute (own budget, not edits)
} as const;

/** The identifier patterns of §3.1, shared so that server, viewer and checks agree. */
export const LIVE_PATTERNS = {
  app: /^[a-z0-9][a-z0-9-]{0,31}$/,             // app and item ids in the settings
  source: /^[a-z][a-z0-9-]{0,31}$/,             // source id: a source is a part of the scene, so its id is a part id
  key: /^[a-z2-7]{10}$/,                         // run key (base32)
  session: /^scene-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,   // an app's session (shared/run-name.ts)
  started: /^[0-9a-hjkmnp-tv-z]{4}(-[0-9a-hjkmnp-tv-z]{4}){3}$/,   // a session an app named itself when the room's page started it (an item with `starts`)
  view: /^[A-Za-z0-9._:-]{1,64}$/,               // view id
  run: /^[A-Za-z0-9_-]{1,64}$/,                  // app-side run id (reports, status messages)
  part: /^[a-z0-9][a-z0-9_-]{0,79}$/,            // part id (as parts.add names a part)
  screen: /^S_[A-Za-z0-9_]{1,78}$/,              // S_ member id
} as const;

export interface SceneContent {
  sources: Record<string, ContentSource>;                 // id ^[a-z][a-z0-9-]{0,31}$, a part id of the scene
  shows: Record<string, Record<string, Show>>;            // part id → S_ member id → show
}
export type ContentSource = AppSource | PageSource;
/** An app item's session: a random key the session's id is worked out from (a session of this scene's own), or a session's
 *  id itself (one a person gave it to join). */
export type RunRef = { key: string } | { session: string };                                                 // key ^[a-z2-7]{10}$, session LIVE_PATTERNS.session
export interface AppSource  { kind: "app";  app: string; item: string; label: string; run: RunRef }
export interface PageSource { kind: "page"; url: string; label: string }                                     // url passed frameAddress
export interface Show { source: string; view?: string }  // view ^[A-Za-z0-9._:-]{1,64}$, required iff the source is an app source

export interface LiveApps {
  format: "live-surfaces/1"; apps: LiveApp[]; publicSites: string[];
  /** The other site, which plays the scenes this one does not: a scene of its things is refused here with its address, and the page
   *  forwards a scene this site does not hold there. */
  otherSite: string;
  /** Public sites whose pages load at once, without the one click per site per browser (a subset of publicSites). */
  trustedSites?: string[];
  /** The layout a simulation uses (simulation.start): which view of an app goes on which screen, where the item has it. A
   *  screen named here for one app is left to that app. (The demo's own content until 2026-12-05, hence the name.) */
  demo?: LayoutShow[];
}
/** One screen of the simulation layout. `item` says which item the entry was written for; it is not read. */
export interface LayoutShow { part: string; screen: string; app: string; item?: string; view: string }
/** `lettingIn` and `messages`: the paths at the app's origin where a page is let in and sends its messages. An app has them
 *  when one of its items is started by the room's page (`starts`). */
export interface LiveApp  { id: string; label: string; origin: string; items: LiveItem[]; lettingIn?: string; messages?: string }
/** An item is a scene of the app, by its id, with the views a screen may show of it. `page` is the template of a view's
 *  address: `{session}`, `{scene}` (the item's id) and `{view}` are filled in, and for a view with a `kind` also `{kind}`,
 *  `{component}` and `{role}` (the role that only sees, SCREEN_ROLE).
 *  `starts`: the item is a scenario of the app by its name, and a session of it is started by the room's page
 *  (viewer/src/app-start.ts), never worked out from a key: the page takes the role `leads`, opens every view that says
 *  `in` and `of`, and makes the role for the screens, which sees `sees`. No frame is ever opened with `leads`. */
export interface LiveItem { id: string; label: string; page: string; views: LiveView[]; starts?: { leads: string; sees: string[] } }
/** A view of an item. With `kind`, the app has a page for it at a component: `at` (one that is there from the start), or
 *  `in` + "/" + the last word of `of` (one the room's page opens first: `of` taken into the shelf `in`). A view of a
 *  started item without `kind` has no page: it is kept in the list, placed on no screen, and `note` says why. */
export interface LiveView { id: string; label: string; kind?: ViewKind; in?: string; of?: string; at?: string; note?: string;
  /** the least height of its frame, in CSS px at `LIVE.layoutWidth`, in which its page stands whole: a lower screen is not given it when views are spread */
  high?: number }
export const VIEW_KINDS = ["display", "map", "panel", "3d"] as const;
export type ViewKind = (typeof VIEW_KINDS)[number];
/** The role every screen of a started item takes: it only sees. */
export const SCREEN_ROLE = "screens";
/** The component a view's page opens at, or null for a view without one. */
export function viewComponent(v: LiveView): string | null {
  if (v.at !== undefined) return v.at;
  return v.in !== undefined && v.of !== undefined ? v.in.replace(/\/$/, "") + "/" + v.of.slice(v.of.lastIndexOf("/") + 1) : null;
}
/** The views of an item that a screen can show: all of them, or for a started item those with a page. */
export const pagedViews = (item: LiveItem): LiveView[] => item.starts ? item.views.filter((v) => v.kind !== undefined) : item.views;
/** Whether `session` can be a session of this item: one the app named (a started item), or one worked out from a room's key. */
export const sessionOk = (item: Pick<LiveItem, "starts">, session: string): boolean => (item.starts ? LIVE_PATTERNS.started : LIVE_PATTERNS.session).test(session);
/** A session of the item's form that no room has, for checks of a template. */
export const sampleSession = (item: Pick<LiveItem, "starts">): string => item.starts ? "0000-0000-0000-0000" : "scene-00000000-0000-4000-8000-000000000000";

export type SeenState = "starting" | "showing" | "waiting" | "ended" | "refused" | "not_answering"
  | "awaiting_click" | "not_allowed" | "off";
export const SEEN_STATES: readonly SeenState[] = ["starting", "showing", "waiting", "ended", "refused", "not_answering",
  "awaiting_click", "not_allowed", "off"];
export interface SeenReport { state: SeenState; run?: string; view?: string }   // run ^[A-Za-z0-9_-]{1,64}$

export interface SurfaceInfo {                            // from RoomCatalog.surfaces(asset)
  screen: string; label: string; size: [number, number];  // metres, width × height of the sheet
  flat: boolean; facing: [number, number, number];        // room frame unit normal (east, north, up)
  centre: [number, number, number];                       // asset frame, posed
}

export interface AddressPolicy { mode: "public" | "local"; self: string; apps: LiveApp[]; publicSites: string[]; typed?: boolean; app?: LiveApp }
export interface ContentContext { apps: LiveApps; mode: "public" | "local"; self: string }

const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/** Lenient: is this a content block worth keeping? Never throws. Unknown keys and kinds are kept as they are. */
export function contentShapeOk(x: unknown): boolean {
  if (!plain(x) || !plain(x.sources) || !plain(x.shows)) return false;
  try {
    const json = JSON.stringify(x);
    return typeof json === "string" && new TextEncoder().encode(json).length <= LIVE.maxContentBytes;
  } catch { return false; }   // a cycle or a BigInt: not a stored block
}

// ---- the address check (§3.3) ----------------------------------------------------------------------------------

const originOf = (s: string) => { try { return new URL(s).origin; } catch { return s; } };

/** The one address check (§3.3). Every frame address in server and viewer comes from `href` returned here. */
export function frameAddress(raw: string, p: AddressPolicy): { ok: true; href: string; origin: string } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  // 1. Characters. Controls, spaces and C1 controls anywhere (tabs and newlines inside "java\tscript:"), and "\".
  if (typeof raw !== "string") return no("not text");
  if (raw.length > LIVE.maxUrl) return no("longer than " + LIVE.maxUrl + " characters");
  if (/[\u0000- \u007f-\u009f]/.test(raw)) return no("contains spaces or control characters");
  if (raw.includes("\\")) return no("contains a backslash");
  // 2. Absolute only.
  let u: URL;
  try { u = new URL(raw); } catch { return no("not a complete address"); }
  // 3. Scheme.
  const loopbackHttp = u.protocol === "http:" && LOOPBACK.includes(u.hostname);
  if (!(u.protocol === "https:" || (p.mode === "local" && loopbackHttp)))
    return no(u.protocol === "http:" ? "not https" : "the scheme " + u.protocol + " is not allowed");
  // 4. No credentials, no trailing-dot host.
  if (u.username !== "" || u.password !== "") return no("contains a user name or password");
  if (u.hostname.endsWith(".")) return no("the host name ends with a dot");
  // 5. Never Synergon itself.
  if (u.origin === originOf(p.self)) return no("Synergon's own address");
  // 6. Origin allowed.
  const listed = new Set([...p.publicSites, ...p.apps.map((a) => a.origin), ...(p.app ? [p.app.origin] : [])]);
  if (p.app) {
    if (u.origin !== p.app.origin) return no("not on " + p.app.label + "'s address " + p.app.origin);
  } else if (p.mode === "public") {
    if (!p.publicSites.includes(u.origin)) return no("not a site allowed on the public site");
  } else if (u.protocol === "http:") {
    if (!p.typed && !p.apps.some((a) => a.origin === u.origin)) return no("a local http address that is neither an app nor typed by you");
  }
  if (u.hostname.includes("xn--") && !listed.has(u.origin)) return no("an international host name that is not listed");
  // 7.
  return { ok: true, href: u.href, origin: u.origin };
}

// ---- YouTube and Vimeo (§3.4) ----------------------------------------------------------------------------------

const VIDEO = /^[A-Za-z0-9_-]{11}$/, LIST = /^[A-Za-z0-9_-]{2,64}$/, VIMEO = /^\d{1,20}$/;
const YOUTUBE = ["youtube.com", "www.youtube.com", "m.youtube.com"], NOCOOKIE = ["youtube-nocookie.com", "www.youtube-nocookie.com"];

/** Seconds from "90", "90s", "1m30s" or "1h2m3s"; null when not a positive time. */
function seconds(t: string | null): number | null {
  if (!t) return null;
  const m = /^(?:(\d{1,5})h)?(?:(\d{1,5})m)?(?:(\d{1,7})s?)?$/.exec(t);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  const n = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return n > 0 ? n : null;
}

/** YouTube and Vimeo links to their embeddable players; other addresses unchanged (§3.4). */
export function embeddable(url: string): string {
  if (typeof url !== "string") return url;
  let u: URL;
  try { u = new URL(url); } catch { return url; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return url;
  if (u.username || u.password || (u.port && u.port !== "443" && u.port !== "80")) return url;
  const host = u.hostname, parts = u.pathname.split("/").filter(Boolean), q = u.searchParams;
  let video: string | null = null;
  if (YOUTUBE.includes(host)) {
    if (parts.length === 1 && parts[0] === "watch") video = q.get("v");
    else if (parts.length === 2 && (parts[0] === "shorts" || parts[0] === "embed")) video = parts[1]!;
    else if (!(parts.length === 1 && parts[0] === "playlist")) return url;
  } else if (host === "youtu.be") {
    if (parts.length !== 1) return url;
    video = parts[0]!;
  } else if (NOCOOKIE.includes(host)) {
    if (parts.length !== 2 || parts[0] !== "embed") return url;
    video = parts[1]!;
  } else if (host === "vimeo.com" || host === "www.vimeo.com" || host === "player.vimeo.com") {
    const id = host === "player.vimeo.com" ? (parts.length === 2 && parts[0] === "video" ? parts[1]! : "") : (parts.length === 1 ? parts[0]! : "");
    return VIMEO.test(id) ? "https://player.vimeo.com/video/" + id + "?autoplay=1&muted=1&loop=1" : url;
  } else return url;
  if (video === "videoseries") video = null;
  if (video !== null) {
    if (!VIDEO.test(video)) return url;
    const start = seconds(q.get("start") ?? q.get("t"));
    return "https://www.youtube-nocookie.com/embed/" + video + "?autoplay=1&mute=1&playsinline=1&loop=1&playlist=" + video
      + "&rel=0" + (start ? "&start=" + start : "");
  }
  const list = q.get("list");
  if (!list || !LIST.test(list)) return url;
  return "https://www.youtube-nocookie.com/embed/videoseries?list=" + list + "&autoplay=1&mute=1&playsinline=1&loop=1&rel=0";
}

// ---- app pages (§3.5) ------------------------------------------------------------------------------------------

/** A template the settings may hold: relative to the app's origin, no "//" start, no "\" or "@". */
export function templateOk(page: string): boolean {
  return typeof page === "string" && page.length > 0 && page.length <= LIVE.maxUrl && !page.startsWith("//")
    && !page.includes("\\") && !page.includes("@") && !/[\u0000- \u007f-\u009f]/.test(page);
}

/** The address of an app view, or a refusal (§3.5). Run it through `frameAddress` with `app` before framing it. */
export function appPage(app: LiveApp, item: LiveItem, view: string, session: string): { ok: true; href: string } | { ok: false; why: string; picture?: true } {
  const no = (why: string) => ({ ok: false as const, why });
  if (!app.items.some((i) => i.id === item.id)) return no(item.id + " is not an item of " + app.label);
  const found = item.views.find((v) => v.id === view);
  if (!found) return no(view + " is not a view of " + item.label);
  // `picture`: nothing is wrong with the scene, there is only nothing to show yet, and the screen keeps its built-in picture
  if (item.starts && !LIVE_PATTERNS.started.test(session)) return { ...no(item.label + " is not started at " + app.label), picture: true };
  if (item.starts && !found.kind) return { ...no(app.label + " has no page for " + found.label), picture: true };
  if (!sessionOk(item, session)) return no("not a session id");
  if (!templateOk(item.page)) return no("the page template of " + item.label + " is not allowed");
  const filled = item.page.replaceAll("{session}", session).replaceAll("{scene}", encodeURIComponent(item.id))
    .replaceAll("{view}", encodeURIComponent(view)).replaceAll("{kind}", found.kind ?? "")
    .replaceAll("{component}", encodeURIComponent(viewComponent(found) ?? "")).replaceAll("{role}", encodeURIComponent("/" + SCREEN_ROLE));
  let u: URL;
  try { u = new URL(filled, app.origin); } catch { return no("the page template of " + item.label + " does not make an address"); }
  if (u.origin !== app.origin) return no("the page of " + item.label + " leaves " + app.origin);
  return { ok: true, href: u.href };
}

/**
 * The app-side run id (§3.6): the item's page template filled, then the path segment or query value that contained
 * `{session}` (for Leitbild the session id itself). Null when the template has no `{session}`, the segment also depends on
 * the view, or the result is not a valid run id.
 */
export function appRunId(item: LiveItem, session: string): string | null {
  const [path = "", query = ""] = item.page.split("#")[0]!.split("?");
  const pieces = [...path.split("/"), ...query.split("&").map((kv) => kv.slice(kv.indexOf("=") + 1))];
  const raw = pieces.find((s) => s.includes("{session}"));
  if (raw === undefined || raw.includes("{view}")) return null;
  let id: string;
  try { id = decodeURIComponent(raw.replaceAll("{session}", session).replaceAll("{scene}", encodeURIComponent(item.id))); } catch { return null; }
  return LIVE_PATTERNS.run.test(id) ? id : null;
}

// ---- strict validation (§3.6 content.set) ----------------------------------------------------------------------

const refuse = (where: string, what: string) => new Refusal("invalid_content", where + ": " + what,
  "Read content.list for the apps, items, views and allowed sites; sources need kind, label and (app) app, item, run.key or run.session or (page) url; every show names a source, and a view only for app sources.");

function onlyKeys(x: Record<string, unknown>, where: string, required: string[], optional: string[] = []) {
  for (const k of required) if (!(k in x)) throw refuse(where, "missing " + k);
  for (const k of Object.keys(x)) if (!required.includes(k) && !optional.includes(k)) throw refuse(where, "unknown field " + k);
}
function label(x: unknown, where: string): string {
  if (typeof x !== "string" || !x.trim() || x.length > LIVE.maxLabel || /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/.test(x))
    throw refuse(where, "label must be one line of 1–" + LIVE.maxLabel + " characters");
  return x;
}

/**
 * Strict (commands, content.set): the block as it will be stored, or a `Refusal` (`{ code: "invalid_content",
 * message, hint }`, which the server turns into a RoomError). Keys are kept as given; page addresses are stored as
 * `embeddable` + `frameAddress` made them; part maps without shows are dropped. Whether the parts and
 * screens exist is the caller's business (the server refuses a show on a part the scene lacks).
 */
export function validateContent(c: unknown, ctx: ContentContext): SceneContent {
  if (!plain(c)) throw refuse("content", "must be an object with sources and shows");
  onlyKeys(c, "content", ["sources", "shows"]);
  if (!contentShapeOk(c)) throw refuse("content", "sources and shows must be objects, together at most " + LIVE.maxContentBytes + " bytes of JSON");
  const sources: Record<string, ContentSource> = {}, inSources = c.sources as Record<string, unknown>;
  for (const id of Object.keys(inSources)) {
    const where = "content.sources." + id, s = inSources[id];
    if (!LIVE_PATTERNS.source.test(id)) throw refuse(where, "a source id is 1–32 lower-case letters, digits or '-', starting with a letter (a source is a part of the scene)");
    if (!plain(s)) throw refuse(where, "must be an object");
    if (s.kind === "app") {
      onlyKeys(s, where, ["kind", "app", "item", "label", "run"]);
      const app = ctx.apps.apps.find((a) => a.id === s.app);
      if (!app) throw refuse(where, "no app " + JSON.stringify(s.app) + " in this installation");
      const item = app.items.find((i) => i.id === s.item);
      if (!item) throw refuse(where, "no item " + JSON.stringify(s.item) + " in " + app.label);
      if (!plain(s.run)) throw refuse(where, "run must be { key } or { session }");
      let run: RunRef;
      if ("session" in s.run) {
        onlyKeys(s.run, where + ".run", ["session"]);
        if (typeof s.run.session !== "string" || !sessionOk(item, s.run.session))
          throw refuse(where + ".run.session", item.starts ? "a session " + app.label + " named: four groups of four signs" : "a session id: scene- and a lower-case v4 uuid");
        run = { session: s.run.session };
      } else {
        if (item.starts) throw refuse(where + ".run", item.label + " is started at " + app.label + ", which names its session: run must be { session }");
        onlyKeys(s.run, where + ".run", ["key"]);
        if (typeof s.run.key !== "string" || !LIVE_PATTERNS.key.test(s.run.key)) throw refuse(where + ".run.key", "10 characters of a–z and 2–7");
        run = { key: s.run.key };
      }
      sources[id] = { kind: "app", app: app.id, item: item.id, label: label(s.label, where), run };
    } else if (s.kind === "page") {
      onlyKeys(s, where, ["kind", "url", "label"]);
      if (typeof s.url !== "string") throw refuse(where, "url must be text");
      const a = frameAddress(embeddable(s.url), { mode: ctx.mode, self: ctx.self, apps: ctx.apps.apps, publicSites: ctx.apps.publicSites, typed: false });
      if (!a.ok) throw refuse(where + ".url", "refused, " + a.why);
      sources[id] = { kind: "page", url: a.href, label: label(s.label, where) };
    } else throw refuse(where, "kind must be \"app\" or \"page\"");
  }
  const shows: Record<string, Record<string, Show>> = {}, inShows = c.shows as Record<string, unknown>;
  for (const part of Object.keys(inShows)) {
    const where = "content.shows." + part, screens = inShows[part];
    if (!LIVE_PATTERNS.part.test(part)) throw refuse(where, "not a part id");
    if (!plain(screens)) throw refuse(where, "must be an object of screen → show");
    for (const screen of Object.keys(screens)) {
      const at = where + "." + screen, show = screens[screen];
      if (!LIVE_PATTERNS.screen.test(screen)) throw refuse(at, "not a screen id (S_…)");
      if (!plain(show)) throw refuse(at, "must be { source, view? }");
      onlyKeys(show, at, ["source"], ["view"]);
      const source = typeof show.source === "string" ? sources[show.source] : undefined;
      if (!source) throw refuse(at, "no source " + JSON.stringify(show.source) + " in content.sources");
      if (source.kind === "app") {
        if (typeof show.view !== "string" || !LIVE_PATTERNS.view.test(show.view)) throw refuse(at, "an app source needs a view");
        const item = ctx.apps.apps.find((a) => a.id === source.app)!.items.find((i) => i.id === source.item)!;
        if (!pagedViews(item).some((v) => v.id === show.view)) throw refuse(at, "no view " + JSON.stringify(show.view) + " with a page in " + item.label);
        (shows[part] ??= {})[screen] = { source: show.source as string, view: show.view };
      } else {
        if (show.view !== undefined) throw refuse(at, "a page source takes no view");
        (shows[part] ??= {})[screen] = { source: show.source as string };
      }
    }
  }
  return { sources, shows };
}

// ---- distribution (§3.6) ---------------------------------------------------------------------------------------

export type SkipWhy = "faces up" | "no more views" | "too low";
export interface Distribution { assigned: { screen: string; view: string }[]; skipped: { screen: string; why: SkipWhy }[]; unplaced: string[] }

/** Why a screen is not offered for live content, or null when it is (§3.6 Distribution 1). Curved screens are
 *  offered: a page that sends pictures is drawn on the curve; any other page shows a plate there (step 2). */
export function screenWhy(s: SurfaceInfo): Exclude<SkipWhy, "no more views" | "too low"> | null {
  if (s.facing[2] > LIVE.facingUpLimit) return "faces up";
  return null;
}

/**
 * The offered screens in placement order (§3.6 Distribution 2): area descending, areas within `areaClass` counting
 * as equal (a class is opened by its largest screen); within a class centre Y descending (the operator's left), then
 * centre Z descending (top first); the screen id breaks remaining ties.
 */
export function orderScreens(screens: SurfaceInfo[]): SurfaceInfo[] {
  const area = (s: SurfaceInfo) => s.size[0] * s.size[1];
  const bySize = screens.filter((s) => screenWhy(s) === null).sort((a, b) => area(b) - area(a) || (a.screen < b.screen ? -1 : 1));
  const classes: SurfaceInfo[][] = [];
  for (const s of bySize) {
    const open = classes.at(-1);
    if (open && area(open[0]!) > 0 && area(s) / area(open[0]!) >= LIVE.areaClass) open.push(s);
    else if (open && area(open[0]!) === 0 && area(s) === 0) open.push(s);
    else classes.push([s]);
  }
  return classes.flatMap((c) => c.sort((a, b) => b.centre[1] - a.centre[1] || b.centre[2] - a.centre[2] || (a.screen < b.screen ? -1 : 1)));
}

/** How high a screen's frame is, in CSS px: every frame is laid out `layoutWidth` wide, at the screen's aspect. */
export const frameHeight = ([w, h]: readonly [number, number]): number => w > 0 ? Math.round(LIVE.layoutWidth * h / w) : 0;
/** How high the frame of each of an item's views must be, for `distribute`. */
export const leastHighOf = (item: Pick<LiveItem, "views">) => (view: string): number => item.views.find((v) => v.id === view)?.high ?? 0;

/**
 * An app item's views over one asset's screens (§3.6 Distribution). `views` are the item's view ids in list order;
 * `shownElsewhere` the view ids this item shows on other parts' screens; `leastHigh` how high a view's frame must be (0: any).
 * A screen takes the first view left that stands whole in it; with none of those it is "too low" and keeps what it shows. Pure.
 */
export function distribute(screens: SurfaceInfo[], views: string[], shownElsewhere: Iterable<string>, leastHigh: (view: string) => number = () => 0): Distribution {
  const elsewhere = new Set(shownElsewhere), seen = new Set<string>();
  const toPlace = views.filter((v) => !elsewhere.has(v) && !seen.has(v) && seen.add(v));
  const skipped: Distribution["skipped"] = [];
  for (const s of screens) { const why = screenWhy(s); if (why) skipped.push({ screen: s.screen, why }); }
  const assigned: Distribution["assigned"] = [];
  for (const s of orderScreens(screens)) {
    const n = toPlace.findIndex((v) => leastHigh(v) <= frameHeight(s.size));
    if (n >= 0) assigned.push({ screen: s.screen, view: toPlace.splice(n, 1)[0]! });
    else skipped.push({ screen: s.screen, why: toPlace.length ? "too low" : "no more views" });
  }
  return { assigned, skipped, unplaced: toPlace };
}
