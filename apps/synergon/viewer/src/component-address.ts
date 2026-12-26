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
/** Where a joint stands, as an address says it; nothing where it stands as usual. To a ten-thousandth of a metre or a radian, and of its travel where that is less: what
 *  follows a short lift by a wide turn would else be seen to move when a hand lets go. */
export function valueText(value: number, { lower, upper, neutral, shown }: { lower: number; upper: number; neutral?: unknown; shown?: unknown }): string | undefined {
  const digits = Math.min(12, Math.max(4, Math.ceil(4 - Math.log10(upper - lower)))); if (Math.abs(value - Number(shown ?? neutral)) < 10 ** -digits) return undefined;
  return String(Math.min(upper, Math.max(lower, Number(value.toFixed(digits)))));
}
