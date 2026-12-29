// Where the vehicle in the picture is going: a tall mark that stands on the place, with how far it still is, or another word. It is as large at any distance, and is seen
// through hills and haze; where the place lies beyond the land that is drawn, it stands at the end of that, in the right direction.
import * as THREE from "three"; import type { Flat } from "./track.ts"; import type { World } from "./world.ts";

/** m: no farther off than this is it put. */ const FAR = 800; /** Of the picture's height, and dots at least, so that a low picture's can be read. */ const TALL = .26, LEAST = 84; /** Dots. */ const W = 256, H = 440;
export const written = (m: number) => m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : m < 9950 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000)} km`;

export class Goal {
  private readonly canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }); private readonly map = new THREE.CanvasTexture(this.canvas); private text = ""; private foot?: number; private readonly on = new THREE.Vector3();
  /** Over everything: the sky is drawn last of what hides something, so it has to be drawn with what does not. */
  private readonly sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, sizeAttenuation: false }));
  constructor() { this.map.colorSpace = THREE.SRGBColorSpace; this.sprite.center.set(.5, 0); this.sprite.renderOrder = 100; }
  /** One picture: the vehicle at `from` goes to `to`, if anywhere (national metres). */
  step(world: World, from: Flat | undefined, to: Flat | undefined, says?: string) {
    const s = this.sprite; s.visible = !!from && !!to; if (!from || !to) return; if (s.parent !== world.scene) world.scene.add(s);
    const c = world.country, eye = world.camera.position, [x, z] = c.into(...to), far = Math.hypot(x - eye.x, z - eye.z), k = Math.min(1, FAR / (far || 1)), px = eye.x + (x - eye.x) * k, pz = eye.z + (z - eye.z) * k;
    this.foot = c.height(px, pz) ?? this.foot ?? eye.y - 2; s.position.set(px, this.foot, pz); const part = Math.max(TALL, LEAST / innerHeight), tall = 2 * Math.tan(world.camera.fov * Math.PI / 360) * part; s.scale.set(tall * W / H, tall, 1);
    // where the foot is high in the picture the whole mark comes lower, so that its sign is never cut off
    s.center.y = Math.max(0, Math.min(1, ((this.on.copy(s.position).project(world.camera).y + 1) / 2 + part - 1 + Math.max(.02, 16 / innerHeight)) / part));
    const text = says ?? written(Math.hypot(to[0] - from[0], to[1] - from[1])); if (text !== this.text) this.draw(this.text = text);
  }
  /** Nobody goes anywhere here any more. */
  gone() { this.sprite.visible = false; this.sprite.removeFromParent(); }
  private draw(text: string) {
    const g = this.canvas.getContext("2d")!, beam = g.createLinearGradient(0, 110, 0, H); g.clearRect(0, 0, W, H); beam.addColorStop(0, "#ffb020"); beam.addColorStop(1, "#ffb02040");
    g.fillStyle = "#1a120640"; g.fillRect(W / 2 - 13, 110, 26, H - 110); g.fillStyle = beam; g.fillRect(W / 2 - 9, 110, 18, H - 116); g.beginPath(); g.ellipse(W / 2, H - 14, 46, 12, 0, 0, 2 * Math.PI); g.fillStyle = "#ffb020b0"; g.fill();
    g.beginPath(); g.roundRect(6, 6, W - 12, 104, 26); g.moveTo(W / 2 - 26, 110); g.lineTo(W / 2, 142); g.lineTo(W / 2 + 26, 110); g.fillStyle = "#ffb020"; g.fill(); g.fillStyle = "#1d1505"; g.font = "700 60px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, W / 2, 61, W - 40); this.map.needsUpdate = true;
  }
}
