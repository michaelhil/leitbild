// The installation's apps for live screen content and the sites allowed on the public site (§3.5 of the step-1 plan):
// the committed server/live-apps.json, deployed with Synergon and readable without network. Synergon never calls an
// app; the item lists are refreshed by a local tool (tools/live-apps.ts). A local installation may replace the apps
// with SYNERGON_APPS=<path to a JSON array of LiveApp> (for a local Leitbild on a loopback address); tests pass them.
import { readFileSync } from "node:fs";
import committed from "./live-apps.json";
import { appPage, LIVE, LIVE_PATTERNS, pagedViews, sampleSession, SCREEN_ROLE, templateOk, VIEW_KINDS, type LayoutShow, type LiveApp, type LiveApps, type LiveItem, type LiveView, type ViewKind } from "../shared/room-content.ts";

const LOOPBACK = ["127.0.0.1", "localhost", "[::1]"];
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
/** A component of a session by its full name, as an app with started items writes it: "/exercise/halden-1/displays". */
const component = (x: unknown, where: string): string => {
  if (typeof x !== "string" || !/^\/[A-Za-z0-9 ._/-]{0,199}$/.test(x) || x.includes("//")) throw new Error(where + ": a component by its full name, as /exercise/halden-1");
  return x;
};

function label(x: unknown, where: string): string {
  if (typeof x !== "string" || !x.trim() || x.length > LIVE.maxLabel || /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/.test(x))
    throw new Error(where + ": a label is one line of 1–" + LIVE.maxLabel + " characters");
  return x;
}
/** Fields an app serves that Synergon does not know are ignored (screen protocol: changes are additive only). */
function need(x: Record<string, unknown>, where: string, required: string[]) {
  for (const k of required) if (!(k in x)) throw new Error(where + ": missing " + k);
}
function only(x: Record<string, unknown>, where: string, required: string[], optional: string[] = []) {
  for (const k of required) if (!(k in x)) throw new Error(where + ": missing " + k);
  for (const k of Object.keys(x)) if (!required.includes(k) && !optional.includes(k)) throw new Error(where + ": unknown field " + k);
}
/** An exact origin: https, or (not on the public site) http on a loopback host; nothing after the port. */
function origin(x: unknown, where: string, isPublic: boolean): string {
  let u: URL;
  try { u = new URL(String(x)); } catch { throw new Error(where + ": not an address"); }
  const loopback = u.protocol === "http:" && LOOPBACK.includes(u.hostname);
  if (u.protocol !== "https:" && !(loopback && !isPublic)) throw new Error(where + ": " + x + " is not https" + (isPublic ? "" : " or a loopback http address"));
  if (u.origin !== x) throw new Error(where + ": " + x + " is not an exact origin (write it as " + u.origin + ")");
  return u.origin;
}

/** One app's items (`items` of a LiveApp): each a scene of the app by its id, with its views. */
export function checkItems(items: unknown, app: Pick<LiveApp, "id" | "label" | "origin" | "lettingIn" | "messages">, where = "apps." + app.id + ".items"): LiveItem[] {
  if (!Array.isArray(items) || !items.length) throw new Error(where + ": a non-empty list");
  const seen = new Set<string>();
  return items.map((it, n): LiveItem => {
    const at = where + "[" + n + "]";
    if (!plain(it)) throw new Error(at + ": an object");
    need(it, at, ["id", "label", "page", "views"]);
    // An item id names the source made of it (a part of the scene: server/room-model.ts newSourceId).
    if (typeof it.id !== "string" || !LIVE_PATTERNS.app.test(it.id)) throw new Error(at + ".id: 1–32 lower-case letters, digits or '-'");
    if (seen.has(it.id)) throw new Error(at + ".id: " + it.id + " twice");
    seen.add(it.id);
    if (typeof it.page !== "string" || !templateOk(it.page)) throw new Error(at + ".page: a template relative to the app's origin, without a leading //, \\ or @");
    if (!Array.isArray(it.views) || !it.views.length) throw new Error(at + ".views: a non-empty list");
    const views = new Set<string>();
    // A started item: a scenario of the app, whose session the room's page starts (viewer/src/app-start.ts).
    let starts: LiveItem["starts"];
    if (it.starts !== undefined) {
      const sat = at + ".starts";
      if (!plain(it.starts)) throw new Error(sat + ": an object");
      only(it.starts, sat, ["leads", "sees"]);
      if (!app.lettingIn || !app.messages) throw new Error(sat + ": the app says no lettingIn and messages");
      const leads = component(it.starts.leads, sat + ".leads");
      if (leads === "/" + SCREEN_ROLE) throw new Error(sat + ".leads: the screens' own role leads nothing");
      if (!Array.isArray(it.starts.sees) || !it.starts.sees.length || it.starts.sees.some(s => typeof s !== "string" || !/^[A-Za-z0-9 ._/-]{1,200}$/.test(s)))
        throw new Error(sat + ".sees: a non-empty list of what the screens' role sees, as [\"exercise\"]");
      starts = { leads, sees: it.starts.sees as string[] };
    }
    const item: LiveItem = { id: it.id, label: label(it.label, at + ".label"), page: it.page, views: it.views.map((v, k): LiveView => {
      const vat = at + ".views[" + k + "]";
      if (!plain(v)) throw new Error(vat + ": an object");
      need(v, vat, ["id", "label"]);
      if (typeof v.id !== "string" || !LIVE_PATTERNS.view.test(v.id)) throw new Error(vat + ".id: 1–64 letters, digits or . _ : -");
      if (views.has(v.id)) throw new Error(vat + ".id: " + v.id + " twice");
      views.add(v.id);
      const view: LiveView = { id: v.id, label: label(v.label, vat + ".label") };
      if (v.note !== undefined) view.note = label(v.note, vat + ".note");
      if (v.high !== undefined) {
        if (!Number.isInteger(v.high) || (v.high as number) < 1 || (v.high as number) > 4000) throw new Error(vat + ".high: whole CSS px, 1 to 4000, of a frame " + LIVE.layoutWidth + " px wide");
        view.high = v.high as number;
      }
      if (v.kind === undefined) {
        if (v.in !== undefined || v.of !== undefined || v.at !== undefined) throw new Error(vat + ": in, of and at go with a kind");
        return view;
      }
      if (!starts) throw new Error(vat + ".kind: only a view of a started item has a kind");
      if (!VIEW_KINDS.includes(v.kind as ViewKind)) throw new Error(vat + ".kind: one of " + VIEW_KINDS.join(", "));
      view.kind = v.kind as ViewKind;
      if (v.at !== undefined) {
        if (v.in !== undefined || v.of !== undefined) throw new Error(vat + ": at, or in and of");
        view.at = component(v.at, vat + ".at");
      } else {
        if (typeof v.of !== "string" || !/^[a-z0-9][a-z0-9/-]{0,199}$/.test(v.of)) throw new Error(vat + ".of: what is taken in, as displays/plant/overview (or say at)");
        view.in = component(v.in, vat + ".in"); view.of = v.of;
      }
      return view;
    }), ...(starts ? { starts } : {}) };
    // the template is tried on the first view that has a page; a started item may have none yet
    const first = pagedViews(item)[0];
    if (first) {
      const page = appPage({ ...app, items: [item] }, item, first.id, sampleSession(item));
      if (!page.ok) throw new Error(at + ".page: " + page.why);
      if (starts && new URL(page.href).searchParams.get("role") === starts.leads) throw new Error(at + ".page: a screen is never opened with the role that leads");
    }
    return item;
  });
}

/** One app entry. */
export function checkApp(a: unknown, where: string, isPublic: boolean): LiveApp {
  if (!plain(a)) throw new Error(where + ": an object");
  only(a, where, ["id", "label", "origin", "items"], ["lettingIn", "messages"]);
  if (typeof a.id !== "string" || !LIVE_PATTERNS.app.test(a.id)) throw new Error(where + ".id: 1–32 lower-case letters, digits or '-'");
  // where a page is let in and sends its messages: both or neither, each a path at the app's origin
  const path = (x: unknown, at: string) => { if (typeof x !== "string" || !/^\/[A-Za-z0-9/_-]{1,100}$/.test(x)) throw new Error(at + ": a path at the app's origin, as /messages"); return x; };
  if ((a.lettingIn === undefined) !== (a.messages === undefined)) throw new Error(where + ": lettingIn and messages go together");
  const ways = a.lettingIn === undefined ? {} : { lettingIn: path(a.lettingIn, where + ".lettingIn"), messages: path(a.messages, where + ".messages") };
  const head = { id: a.id, label: label(a.label, where + ".label"), origin: origin(a.origin, where + ".origin", isPublic), ...ways };
  return { ...head, items: checkItems(a.items, head, where + ".items") };
}

/** The whole settings block, strictly. Throws an Error naming the first problem. */
export function checkLiveApps(x: unknown, isPublic: boolean): LiveApps {
  if (!plain(x)) throw new Error("live apps: an object");
  only(x, "live apps", ["format", "apps", "publicSites", "otherSite"], ["trustedSites", "demo"]);
  if (x.format !== "live-surfaces/1") throw new Error("live apps: format must be live-surfaces/1");
  if (!Array.isArray(x.apps)) throw new Error("live apps: apps must be a list");
  const apps = x.apps.map((a, n) => checkApp(a, "apps[" + n + "]", isPublic));
  if (new Set(apps.map(a => a.id)).size !== apps.length) throw new Error("live apps: two apps with one id");
  if (!Array.isArray(x.publicSites)) throw new Error("live apps: publicSites must be a list");
  const publicSites = x.publicSites.map((s, n) => {
    const o = origin(s, "publicSites[" + n + "]", true);
    if (apps.some(a => a.origin === o)) throw new Error("publicSites[" + n + "]: " + o + " is an app's origin");
    return o;
  });
  // Trusted sites load without the click; each must also be an allowed public site.
  let trustedSites: string[] | undefined;
  if (x.trustedSites !== undefined) {
    if (!Array.isArray(x.trustedSites)) throw new Error("live apps: trustedSites must be a list");
    trustedSites = x.trustedSites.map((s, n) => {
      const o = origin(s, "trustedSites[" + n + "]", true);
      if (!publicSites.includes(o)) throw new Error("trustedSites[" + n + "]: " + o + " is not in publicSites");
      return o;
    });
  }
  // The simulation layout is checked for its shape only: a test or local apps file may replace the apps, and a scene
  // may lack an asset or offer a screen differently; simulation.start uses an entry only where it fits.
  let demo: LayoutShow[] | undefined;
  if (x.demo !== undefined) {
    if (!Array.isArray(x.demo)) throw new Error("live apps: demo must be a list of {part, screen, app, item?, view}");
    demo = x.demo.map((e, n): LayoutShow => {
      const at = "live apps: demo[" + n + "]";
      if (!plain(e)) throw new Error(at + ": an object");
      only(e, at, ["part", "screen", "app", "view"], ["item"]);
      for (const k of Object.keys(e)) if (typeof e[k] !== "string" || !e[k]) throw new Error(at + "." + k + ": a non-empty string");
      return { part: e.part as string, screen: e.screen as string, app: e.app as string, ...(e.item !== undefined ? { item: e.item as string } : {}), view: e.view as string };
    });
  }
  const otherSite = origin(x.otherSite, "otherSite", isPublic);
  return { format: "live-surfaces/1", apps, publicSites, otherSite, ...(trustedSites ? { trustedSites } : {}), ...(demo ? { demo } : {}) };
}

/**
 * The settings of this installation: the committed file (or `file`), with `apps` replacing its apps (tests), or else
 * SYNERGON_APPS replacing them on a local installation, and SYNERGON_OTHER_SITE the other site there; `demo` replaces the
 * simulation layout, which otherwise keeps only the entries of the apps there are. `public` (the public server) refuses
 * loopback origins and ignores both variables. Throws at start-up on a bad file.
 */
export function loadLiveApps(o: { file?: string; apps?: LiveApp[]; demo?: LayoutShow[]; public?: boolean } = {}): LiveApps {
  const isPublic = o.public === true;
  const base: unknown = o.file ? JSON.parse(readFileSync(o.file, "utf8")) : structuredClone(committed);
  let apps: unknown = plain(base) ? base.apps : undefined;
  if (o.apps) apps = o.apps;
  else if (!isPublic && process.env.SYNERGON_APPS) {
    try { apps = JSON.parse(readFileSync(process.env.SYNERGON_APPS, "utf8")); }
    catch (e) { throw new Error("SYNERGON_APPS=" + process.env.SYNERGON_APPS + ": " + (e instanceof Error ? e.message : String(e))); }
    if (!Array.isArray(apps)) throw new Error("SYNERGON_APPS names a file that must hold a JSON array of apps");
  }
  const other = !isPublic && process.env.SYNERGON_OTHER_SITE ? { otherSite: process.env.SYNERGON_OTHER_SITE } : {};
  const settings = checkLiveApps(plain(base) ? { ...base, apps, ...other, ...(o.demo ? { demo: o.demo } : {}) } : base, isPublic);
  const ids = new Set(settings.apps.map(a => a.id));
  if (settings.demo) settings.demo = settings.demo.filter(e => ids.has(e.app));
  return settings;
}

/** The page's frame policy for the public release (§3.12): the app origins and allowed sites, sorted, nothing else
 *  (never default-src or child-src). tools/room-dist.ts writes it right after <head>; tools/deploy.ts checks it live. */
export function frameSrcMeta(apps: LiveApps = loadLiveApps({ public: true })): string {
  const origins = [...new Set([...apps.apps.map(a => a.origin), ...apps.publicSites])].sort();
  return '<meta http-equiv="Content-Security-Policy" content="frame-src ' + origins.join(" ") + '">';
}
