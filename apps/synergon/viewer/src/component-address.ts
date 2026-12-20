// What the component page shows, as its address says it: #<component>/<part>?<name>=<value>&… What is as usual is not named. Each name
// belongs to the one that reads it, and none is listed here: what the page can show tomorrow needs nothing from this file.
export type At = Readonly<Record<string, string | undefined>>;
export function readAt(hash: string): At {
  let text = hash.replace(/^#/, "").replace(/[^\w/-]+$/, "");        // a sentence may have left its full stop or bracket behind
  if (!text.includes("?")) try { text = decodeURIComponent(text); } catch { /* not encoded by a mail program, only broken */ }
  const [path = "", more] = text.split("?"), [id, ...part] = path.split("/");
  return { ...Object.fromEntries(new URLSearchParams(more)), id: id || undefined, part: part.join("/") || undefined };
}
export function hrefOf({ id = "", part, ...more }: At): string {
  const plain = (s: string) => encodeURIComponent(s).replace(/%2F/g, "/").replace(/%2C/g, ","), named = Object.entries(more).flatMap(([k, v]) => v ? [plain(k) + "=" + plain(v)] : []).join("&");
  return "#" + plain(id) + (part ? "/" + plain(part) : "") + (named && "?" + named);
}
