// The mouse's choices on three's own controls: this reaches into one of their own functions, so it stands or falls with the version that is installed.
import { expect, test } from "bun:test";
import { type Mouse, OUR_MOUSE, type OwnMouse } from "@leitbild/view";
import { MOUSE, PerspectiveCamera, Spherical } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mouseOn } from "./mouse.ts";

const made = (now: Mouse) => { let is = now, told = () => {}; const own: OwnMouse = { read: () => is, change(to) { is = to; told(); }, heard(f) { told = f; return () => { told = () => {}; }; } }, camera = new PerspectiveCamera(); camera.position.set(0, 0, 5); const c = new OrbitControls(camera), stop = mouseOn(c, own); return { c, own, stop, camera }; };
const steep = (camera: PerspectiveCamera) => new Spherical().setFromVector3(camera.position).phi;
test("ours leaves the controls as they are; what is chosen counts at once, and no more once it has ended", () => {
  const { c, own, stop } = made(OUR_MOUSE), is = () => [c.rotateSpeed, c.zoomSpeed, c.mouseButtons.LEFT, c.mouseButtons.RIGHT]; expect(is()).toEqual([1, 1, MOUSE.ROTATE, MOUSE.PAN]);
  own.change({ left: "moves", flips: false, wheel: true, speed: 2 }); expect(is()).toEqual([2, -2, MOUSE.PAN, MOUSE.ROTATE]); stop(); own.change(OUR_MOUSE); expect(is()).toEqual([2, -2, MOUSE.PAN, MOUSE.ROTATE]);
});
test("up and down go the other way round, and the wheel too", () => {
  const turned = (m: Mouse) => { const { c, camera } = made(m), was = steep(camera); (c as unknown as { _rotateUp(a: number): void })._rotateUp(.2); c.update(); return steep(camera) - was; }; expect(turned(OUR_MOUSE)).toBeCloseTo(-.2, 5); expect(turned({ ...OUR_MOUSE, flips: true })).toBeCloseTo(.2, 5);
  const step = (m: Mouse) => (made(m).c as unknown as { _getZoomScale(d: number): number })._getZoomScale(100); expect(step(OUR_MOUSE)).toBeCloseTo(.95, 5); expect(step({ ...OUR_MOUSE, wheel: true })).toBeCloseTo(1 / .95, 5);
});
