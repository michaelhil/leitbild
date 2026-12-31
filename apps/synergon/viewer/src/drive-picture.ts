// Whether the picture of a driven machine may be drawn coarser by itself where it is slow (drive-stage.ts, drive-pace.ts): the choice that this browser keeps for every
// machine, and its row in the panel. The row is there before the 3D stage is, so that the panel is the same from its first moment; the stage listens once it stands.
import { button, h, store, stored } from "../../packages/bar/dom.ts";

const KEY = "synergon.drive.picture", FULL = "full", ITSELF = "by-itself", SAYS = "Where the picture is slow";
export interface Picture {
  /** The row for the panel. */ readonly row: HTMLElement;
  /** It may be drawn coarser by itself; else it is drawn in full, however slow. */ readonly on: boolean;
  /** Chooses, and keeps it. */ let(on: boolean): void;
  /** Who draws, told of every change. */ heard?: (on: boolean) => void;
}
export function pictureChoice(): Picture {
  let on = stored(KEY) !== FULL; const ways = ([[true, "Coarser"], [false, "In full"]] as const).map(([is, label]) => { const b = button(label, () => picture.let(is)); b.setAttribute("aria-label", `${SAYS}: ${label}`); return { is, b }; });
  const tell = () => { for (const { is, b } of ways) b.setAttribute("aria-pressed", String(is === on)); }; tell();
  const picture: Picture = { row: h("div", "dr-picture", h("span", null, SAYS), h("span", "cp-ways", ...ways.map(({ b }) => b))), get on() { return on; }, let(is) { if (is === on) return; on = is; store(KEY, on ? ITSELF : FULL); tell(); picture.heard?.(on); } };
  return picture;
}
