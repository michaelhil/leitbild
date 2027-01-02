// The four choices for the mouse ("Set up controls", Mouse) on a view that three's own OrbitControls turn.
import { type Mouse, ownMouse, turnsBy, wheelBy } from "@leitbild/view";
import { MOUSE } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";

/** What of the controls is changed; `_rotateUp` is where they turn up and down, which they have no choice for. */
type Orbits = Pick<OrbitControls, "mouseButtons" | "rotateSpeed" | "zoomSpeed"> & { _rotateUp(angle: number): void };
/** Turns the controls by what somebody chose, from now on and after every change. What is given back ends that. */
export function mouseOn(controls: Orbits | OrbitControls, own = ownMouse(window)): () => void {
  const c = controls as Orbits, { rotateSpeed, zoomSpeed } = c, up = c._rotateUp.bind(c); let flip = 1;
  c._rotateUp = (angle) => up(angle * flip);
  const set = (m: Mouse) => { const [across, along] = turnsBy(m), moves = m.left === "moves"; c.rotateSpeed = rotateSpeed * across; flip = along < 0 ? -1 : 1; /* a wheel that goes the other way is a power of one over what it is */ c.zoomSpeed = zoomSpeed * wheelBy(m); c.mouseButtons.LEFT = moves ? MOUSE.PAN : MOUSE.ROTATE; c.mouseButtons.RIGHT = moves ? MOUSE.ROTATE : MOUSE.PAN; };
  set(own.read()); return own.heard(() => set(own.read()));
}
