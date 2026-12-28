// The three-cornered boards beside a told line (./course.ts): yellow, with a black border and black figures, or plain yellow where one only marks a place. What they mean the page round this
// one knows. Their size and height are ours, for no source we can read gives them; their form and colours are those of Norway's traffic rules, chapter 8 (signals 68 A, B and D).
import * as THREE from "three"; import type { Course, Sign } from "./course.ts"; import { Faces } from "./trackway.ts"; import type { World } from "./world.ts";

/** m: a side of a board with figures and of a marker; its middle over the rails and from the middle of the track. */ const SIDE = .9, PLAIN = .6, HIGH = 2.15, ASIDE = 2.55;
/** Points of a painted board along its side; its border, as a part of the side. */ const WIDE = 256, BORDER = .075;
const YELLOW = "#f7d117", BLACK = "#111111", BACK: [number, number, number] = [.33, .34, .35], POST: [number, number, number] = [.45, .47, .48], TALL = Math.sqrt(3) / 2;
const paint = (s: Sign) => {
  const c = document.createElement("canvas"), w = c.width = WIDE, h = c.height = Math.ceil(WIDE * TALL), g = c.getContext("2d")!, up = s.points === "up"; g.fillStyle = YELLOW; g.fillRect(0, 0, w, h);
  if (s.says !== undefined) {
    g.strokeStyle = BLACK; g.lineWidth = w * BORDER * 2; g.beginPath(); g.moveTo(0, up ? h : 0); g.lineTo(w, up ? h : 0); g.lineTo(w / 2, up ? 0 : h); g.closePath(); g.stroke();
    // the figures stand where the board is wide: a third of its height from the broad side
    const big = h * (s.says.length > 1 || s.small ? .43 : .52), y = up ? h * .69 : h * .31, font = (size: number) => `700 ${size}px system-ui, sans-serif`; g.fillStyle = BLACK; g.textBaseline = "middle"; g.textAlign = "left"; g.font = font(big); const a = g.measureText(s.says).width; g.font = font(big * .6); const b = s.small ? g.measureText(s.small).width : 0;
    g.font = font(big); g.fillText(s.says, (w - a - b) / 2, y); if (s.small) { g.font = font(big * .6); g.fillText(s.small, (w - a - b) / 2 + a, y + big * .14); }
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
};
/** The front of a board, towards who reads it: they come along x, the board stands across. */
const front = (side: number, up: boolean) => { const w = side / 2, h = side * TALL, g = new THREE.BufferGeometry(), low = -h / 2, top = h / 2; g.setAttribute("position", new THREE.Float32BufferAttribute(up ? [-.03, low, -w, -.03, low, w, -.03, top, 0] : [-.03, top, w, -.03, top, -w, -.03, low, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(up ? [0, 0, 1, 0, .5, 1] : [1, 1, 0, 1, .5, 0], 2)); g.computeVertexNormals(); return g; };
interface Stands { track: string; e: number; n: number; root: THREE.Object3D; /** It is in the picture. */ joined?: true }

export class Signs {
  private all: Stands[]; private readonly looks = new Map<string, THREE.Material>(); private readonly shapes = new Map<string, THREE.BufferGeometry>(); private readonly plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide });
  constructor(private readonly course: Course, private readonly within: number) { this.all = (course.word.signs ?? []).map((s) => this.stand(course, s)); }
  /** More of the line is there (course.take): its boards stand. */
  take(signs: readonly Sign[]) { this.all.push(...signs.map((s) => this.stand(this.course, s))); }
  /** A part of the line went (course.drop): the boards on its tracks go. */
  drop(tracks: readonly string[]) { const is = new Set(tracks); this.all = this.all.filter((s) => { if (!is.has(s.track)) return true; s.root.removeFromParent(); return false; }); }
  private once<T>(all: Map<string, T>, key: string, make: () => T): T { const had = all.get(key); if (had) return had; const made = make(); all.set(key, made); return made; }
  /** On the right of whoever reads it. */
  private stand(course: Course, s: Sign): Stands {
    const at = course.spot(s.track, s.m), de = at.de * s.faces, dn = at.dn * s.faces, e = at.e + dn * ASIDE, n = at.n - de * ASIDE, up = s.points === "up", side = s.says === undefined ? PLAIN : SIDE, root = new THREE.Group(), kind = `${s.points} ${side}`;
    // the boards throw light back: a little of their own colour shows in the dark too
    const look = this.once(this.looks, `${kind} ${s.says ?? ""} ${s.small ?? ""}`, () => { const map = paint(s); return new THREE.MeshStandardMaterial({ map, roughness: .6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .3 }); });
    const post = new THREE.Mesh(this.once(this.shapes, `post ${kind}`, () => { const f = new Faces(), w = side / 2, h = side * TALL / 2; f.block([0, -1.5 - HIGH, -.035], [.07, h * .8, .035], POST); const y = up ? -h : h; f.quad([-.02, y, -w], [-.02, y, w], [-.02, -y, 0], [-.02, -y, 0], BACK); return f.shape(); }), this.plain), board = new THREE.Mesh(this.once(this.shapes, kind, () => front(side, up)), look);
    post.castShadow = true; root.add(post, board); root.position.y = at.h + HIGH; root.rotation.y = Math.atan2(dn, de); return { track: s.track, e, n, root };
  }
  step(world: World) {
    for (const s of this.all) if (!s.joined) { s.joined = true; s.root.visible = false; world.scene.add(s.root); }
    const c = world.country, eye = world.camera.position; for (const s of this.all) { const [x, z] = c.into(s.e, s.n); s.root.visible = Math.hypot(x - eye.x, z - eye.z) < this.within && c.height(x, z) !== undefined; s.root.position.x = x; s.root.position.z = z; }
  }
}
