// The screen a machine has in its own cab: one or two readings in large figures or, while it goes backwards, what its rear camera sees. Which node
// it is and what it shows the simulation says (`dash` in shared/simulation.ts); how large it is, the model.
import * as THREE from "three";

/** Points of the painted picture along its longer side, and of the camera's. */
const PAINTED = 512, SEEN = 360;
export class Dash {
  /** What the rear camera sees goes in here. */
  readonly seen: THREE.WebGLRenderTarget; readonly shape: number;
  private readonly paint = document.createElement("canvas"); private readonly figures: THREE.CanvasTexture; private readonly look: THREE.MeshBasicMaterial; private readonly mesh: THREE.Mesh; private was = "";
  constructor(node: THREE.Object3D) {
    let mesh: THREE.Mesh | undefined; node.traverse((o) => { if (o instanceof THREE.Mesh) mesh ??= o; }); if (!mesh) throw new Error("the machine's screen has no surface"); this.mesh = mesh;
    mesh.geometry.computeBoundingBox(); const { x, y, z } = mesh.geometry.boundingBox!.getSize(new THREE.Vector3()), [, b, a] = [x, y, z].sort((p, q) => p - q) as [number, number, number], upright = z >= y; this.shape = upright ? b / a : a / b;
    const size = (long: number) => upright ? [Math.round(long * b / a), long] as const : [long, Math.round(long * b / a)] as const;
    [this.paint.width, this.paint.height] = size(PAINTED); this.figures = new THREE.CanvasTexture(this.paint); this.figures.colorSpace = THREE.SRGBColorSpace; this.figures.flipY = false; this.figures.anisotropy = 8;
    // a mirror's picture, as such a screen shows it: what is on the left behind is on its left
    this.seen = new THREE.WebGLRenderTarget(...size(SEEN), { type: THREE.HalfFloatType, samples: 4 }); this.seen.texture.wrapS = THREE.RepeatWrapping; this.seen.texture.repeat.set(-1, -1); this.seen.texture.offset.set(1, 1);
    this.look = new THREE.MeshBasicMaterial({ map: this.figures, fog: false }); [mesh.material].flat().forEach((m) => m.dispose()); mesh.material = this.look; mesh.castShadow = false;
  }
  /** `lines`: a word and its figure each. `back`: the camera's picture instead. */
  show(lines: readonly (readonly [string, string])[], back: boolean) {
    this.look.map = back ? this.seen.texture : this.figures; const now = lines.flat().join("|"); if (now === this.was) return; this.was = now;
    const { width: w, height: h } = this.paint, g = this.paint.getContext("2d")!, row = h / lines.length; g.fillStyle = "#0b0f12"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle";
    lines.forEach(([name, figure], i) => {
      const at = row * i, word = name[0]!.toUpperCase() + name.slice(1); if (i) { g.fillStyle = "#39434a"; g.fillRect(w * .12, at - 1, w * .76, 2); }
      const fit = (text: string, size: number, weight: number) => { g.font = `${weight} ${size}px system-ui, sans-serif`; const wide = g.measureText(text).width; if (wide > w * .86) g.font = `${weight} ${size * w * .86 / wide}px system-ui, sans-serif`; };
      g.fillStyle = "#aab4b9"; fit(word, h * .075, 500); g.fillText(word, w / 2, at + row * .24); g.fillStyle = i ? "#f1f3f2" : "#ffc94d"; fit(figure, h * .19, 650); g.fillText(figure, w / 2, at + row * .6);
    });
    this.figures.needsUpdate = true;
  }
  /** Draws what the rear camera sees, if the screen itself is in `view`. It cannot show itself. */
  lookBack(renderer: THREE.WebGLRenderer, scene: THREE.Scene, from: THREE.Camera, view: THREE.Camera) {
    if (this.look.map !== this.seen.texture || !new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)).intersectsObject(this.mesh)) return;
    const { shadowMap } = renderer, was = shadowMap.autoUpdate; shadowMap.autoUpdate = false; this.mesh.visible = false; renderer.setRenderTarget(this.seen); renderer.render(scene, from); renderer.setRenderTarget(null); this.mesh.visible = true; shadowMap.autoUpdate = was;
  }
  dispose() { this.figures.dispose(); this.seen.dispose(); this.look.dispose(); }
}
