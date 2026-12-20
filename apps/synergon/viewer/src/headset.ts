// The headset: a 3D view seen through a VR headset (built for a Meta Quest 3; any other whose browser offers WebXR, the
// browsers' standard for headsets). Loaded only where the browser has a headset (headset-offer.ts). Two modes: virtual reality (the view all around) and mixed reality (the headset's cameras show
// the wearer's own room, and the view's objects stand in it).
//
// The wearer starts where the view says, wherever in their own room they are and whichever way they face there: seated in a
// person's eyes exactly (whatever the wearer's own height), or standing on the floor at the wearer's own height. The left stick walks where the head looks, the right stick turns the wearer in
// steps, A or X goes back to the start. Where the view has something to hold (a component), a grip button takes hold of it:
// it moves and turns with that hand, about its own middle, and stays where it is let go; A or X puts it back too. Each
// controller is shown as a small ball with a short line where it points.
//
// A headset's browser may stop the page's animation frames while it shows the headset (a Quest does), and what waits for
// one (people breathing, poses arriving, a simulation, programs being built) would stand still: `frames` below runs them
// with the headset's frames instead. Meanwhile a drawing for the page's canvas goes to the headset in a headset frame and
// is skipped between them; a drawing into a picture of the page's own (a render target) is made as without a headset.
//
// A view draws each headset frame in one drawing: between two, a headset may forget how far away everything is, and the
// picture so far (three.js, updateMultisampleRenderTarget). So the controllers' marks are put into the view's own scene.
import * as THREE from "three";
import { LOCAL } from "./local.ts";

export type HeadsetMode = "vr" | "ar";
/** Each mode, as the browser calls it, and what a page calls it. */
const OFFERS: [HeadsetMode, XRSessionMode, string, string][] = [
  ["vr", "immersive-vr", "Virtual reality", "Show it in the headset, all around you"],
  ["ar", "immersive-ar", "Mixed reality", "Show it in the headset, standing in your own room"],
];

/** Viewing and comfort choices. Walking at full stick in m/s (a calm walk), one turn step in degrees, how far a stick must
 *  move before it counts (a Quest stick rests a little off centre), the frame rate asked for (Quest: 72, 80, 90 or 120;
 *  the lowest leaves the most time per frame), the near plane in metres (the eyes may come close to a screen), and the
 *  controller marks: the ball's radius and the pointing line's length in metres, and their colour (the pages' accent). */
export const HEADSET = { walk: 1.2, turnDeg: 30, deadZone: .25, frameRate: 72, near: .02, ball: .012, line: .08, colour: 0x1d8f77 } as const;

/** Where the wearer starts, in the view's three.js frame (y up, metres). Seated: the eyes are put exactly at `at`.
 *  Standing: `at` is a point on the floor and the eyes are at the wearer's own height above it. `rest`: where what can be held
 *  stands at the start, as a change of its place (as `held`); none: where the view has it. */
export interface HeadsetStart { at: THREE.Vector3; look: THREE.Vector3; seated: boolean; rest?: THREE.Matrix4 }

/** A 3D view that can be shown in a headset. */
export interface HeadsetHost {
  readonly renderer: THREE.WebGLRenderer;
  /** What its frames draw: the controllers' marks are in it while the headset shows the view. */
  readonly scene: THREE.Scene;
  /** Where the wearer starts (read when the headset starts showing the view, and again on A or X). */
  start(): HeadsetStart;
  /** The headset started showing the view (its mode) or stopped (null): what the view shows otherwise there. */
  shown(mode: HeadsetMode | null): void;
  /** Draw one headset frame, in one drawing, with this camera (it carries both eyes). `held`: where the wearer has put
   *  what the view lets them hold, as a change of its place in the view's frame. */
  frame(camera: THREE.PerspectiveCamera, held: THREE.Matrix4): void;
  /** What a grip takes hold of, by its middle in the view's frame as drawn without `held`; none: nothing can be held. */
  holdable?(): THREE.Vector3 | null;
}

/** What a page offers: a button's words, and what it does. */
export interface HeadsetOffer {
  mode: HeadsetMode; label: string; title: string;
  /** Show a view in the headset until the wearer leaves (the headset's own menu button). Call it first thing in a click: the
   *  browser asks for the headset only then, before any wait. `prepare` readies the view and says how to draw it. Resolves
   *  once the headset shows the view. */
  show(prepare: () => HeadsetHost | Promise<HeadsetHost>): Promise<void>;
}
/** The offers of a browser that has a headset (headset-offer.ts asks), with mixed reality if `mixed`. From now on the page's
 *  frames are followed. */
export function offers(mixed: boolean): HeadsetOffer[] {
  frames.follow();
  return OFFERS.slice(0, mixed ? 2 : 1).map(([mode, kind, label, title]) => ({ mode, label, title, async show(prepare) {
    const session = await navigator.xr!.requestSession(kind, { requiredFeatures: ["local-floor"], optionalFeatures: ["layers"] });
    try { await show(session, mode, await prepare()); }
    catch (e) { void session.end().catch(() => {}); throw e; }
  } }));
}

async function show(session: XRSession, mode: HeadsetMode, host: HeadsetHost) {
  const { renderer } = host, xr = renderer.xr;
  // the wearer's frame in the view: the headset's own space sits on it, so moving the wearer moves this
  const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(70, 1, HEADSET.near, 2000);
  rig.add(camera);
  const held = new THREE.Matrix4();
  /** Puts the wearer at the start, from where their head is in their own room (`camera`): the rig is turned about the
   *  vertical so that the head faces where the start looks, and stands so that the head is there. */
  const begin = () => {
    const { at, look, seated, rest } = host.start(), eyes = camera.position.clone(), facing = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    rig.rotation.set(0, Math.atan2(look.x, look.z) - Math.atan2(facing.x, facing.z), 0);
    if (!seated) eyes.y = 0;
    rig.position.copy(at).sub(eyes.applyEuler(rig.rotation));
    rig.updateMatrixWorld(true);
    if (rest) held.copy(rest); else held.identity();
  };
  const marks = controllerMarks(), guard = guardRenders(renderer);
  host.scene.add(marks.group);
  let ended = false;
  // three.js announces the end once the canvas has its own size back
  const end = () => {
    if (ended) return; ended = true;
    xr.removeEventListener("sessionend", end);
    renderer.setAnimationLoop(null);      // also the loop of its own that three.js starts when a headset leaves
    guard.release(); xr.enabled = false; host.scene.remove(marks.group); marks.dispose();
    host.shown(null); frames.give();
  };
  xr.addEventListener("sessionend", end);
  frames.take();
  try {
    xr.enabled = true;
    xr.setReferenceSpaceType("local-floor");
    await xr.setSession(session);
  } catch (e) { end(); throw e; }
  if (ended) return;
  void session.updateTargetFrameRate?.(HEADSET.frameRate).catch(() => { /* the headset's own rate */ });
  host.shown(mode);
  const pressed = new Map<XRInputSource, boolean[]>();
  let last = 0, begun = false, turned = false, count = 0;
  const head = new THREE.Vector3(), look = new THREE.Vector3();
  // checks on a local installation (tools/headset-check.ts): whether it shows, how many frames, where the head is in the
  // view and which way it looks, where the held thing is
  if (LOCAL) (window as unknown as Record<string, unknown>).__synergonHeadset = { on: () => !ended, frames: () => count,
    head: () => head.toArray(), look: () => look.toArray(), held: () => held.toArray() };
  /** The hand holding, with where it and the held thing were when it took hold. */
  let grip: { source: XRInputSource; hand: THREE.Matrix4; held: THREE.Matrix4; middle: THREE.Vector3 } | null = null;
  const s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  xr.setAnimationLoop((time, frame) => {
    const target = renderer.getRenderTarget(), dt = last ? Math.min(.1, (time - last) / 1000) : 0;
    last = time;
    frames.run(time);
    const space = xr.getReferenceSpace(), pose = space && frame.getViewerPose(space);
    if (!pose) return;      // the headset does not know where it is (yet)
    new THREE.Matrix4().fromArray(pose.transform.matrix).decompose(camera.position, camera.quaternion, camera.scale);
    if (!begun) { begun = true; begin(); }
    // the controllers: where each hand is in the view, its sticks and buttons
    let walk = new THREE.Vector2(), turn = 0, again = false;
    const hands = new Map<XRInputSource, THREE.Matrix4>();
    for (const source of session.inputSources) {
      const at = source.gripSpace && frame.getPose(source.gripSpace, space);
      if (at) hands.set(source, new THREE.Matrix4().multiplyMatrices(rig.matrixWorld, new THREE.Matrix4().fromArray(at.transform.matrix)));
      const pad = source.gamepad;
      if (!pad) continue;
      const [x = 0, y = 0] = pad.axes.length >= 4 ? [pad.axes[2], pad.axes[3]] : [pad.axes[0], pad.axes[1]];
      if (source.handedness === "right") turn = x; else walk = new THREE.Vector2(x, y);
      const was = pressed.get(source) ?? [], now = pad.buttons.map(b => b.pressed);
      if (now[4] && !was[4]) again = true;
      // the grip: takes hold on pressing, if the view has something to hold and no other hand holds it
      if (now[1] && !was[1] && !grip && hands.has(source)) {
        const middle = host.holdable?.();
        if (middle) grip = { source, hand: hands.get(source)!.clone(), held: held.clone(), middle: middle.clone().applyMatrix4(held) };
      }
      if (!now[1] && grip?.source === source) grip = null;
      pressed.set(source, now);
    }
    if (grip && ![...session.inputSources].includes(grip.source)) grip = null;
    if (again) { begin(); grip = null; }
    // held: it turns as the hand has turned since taking hold, about its middle, and moves as far as the hand has
    const hand = grip && hands.get(grip.source);
    if (grip && hand) {
      const from = new THREE.Vector3(), turnFrom = new THREE.Quaternion(), to = new THREE.Vector3(), turnTo = new THREE.Quaternion();
      grip.hand.decompose(from, turnFrom, s); hand.decompose(to, turnTo, s);
      const by = turnTo.multiply(turnFrom.invert()), middle = grip.middle.clone().add(to.sub(from));
      held.makeTranslation(-grip.middle.x, -grip.middle.y, -grip.middle.z).premultiply(new THREE.Matrix4().makeRotationFromQuaternion(by))
        .premultiply(new THREE.Matrix4().makeTranslation(middle.x, middle.y, middle.z)).multiply(grip.held);
    }
    // the wearer: turned in steps about the head, walked where the head looks
    camera.getWorldPosition(head);
    if (Math.abs(turn) < HEADSET.deadZone) turned = false;
    else if (!turned) {
      turned = true;
      const by = -Math.sign(turn) * THREE.MathUtils.degToRad(HEADSET.turnDeg);
      rig.position.sub(head).applyAxisAngle(up, by).add(head);
      rig.rotation.y += by;
    }
    if (walk.length() >= HEADSET.deadZone && dt > 0) {
      const ahead = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld).setY(0), side = new THREE.Vector3(1, 0, 0).transformDirection(camera.matrixWorld).setY(0);
      if (ahead.lengthSq() > 1e-6 && side.lengthSq() > 1e-6) {
        const k = Math.min(1, walk.length()) * HEADSET.walk * dt / walk.length();
        rig.position.addScaledVector(ahead.normalize(), -walk.y * k).addScaledVector(side.normalize(), walk.x * k);
      }
    }
    rig.updateMatrixWorld(true); camera.getWorldPosition(head); camera.getWorldDirection(look);
    marks.place([...hands].map(([source, at]) => ({ at, holding: grip?.source === source })));
    guard.into = target;
    count++;
    try { host.frame(camera, held); } finally { guard.into = null; }
  });
}

/** The controllers as small balls with a line where they point; what stands in front hides them. A holding hand's ball is
 *  larger. */
function controllerMarks() {
  const group = new THREE.Group(), material = new THREE.MeshBasicMaterial({ color: HEADSET.colour, toneMapped: false, fog: false });
  const ball = new THREE.SphereGeometry(HEADSET.ball, 16, 12), line = new THREE.CylinderGeometry(HEADSET.ball / 5, HEADSET.ball / 5, HEADSET.line, 8);
  line.rotateX(-Math.PI / 2); line.translate(0, 0, -HEADSET.line / 2);
  return {
    group,
    place(hands: { at: THREE.Matrix4; holding: boolean }[]) {
      while (group.children.length < hands.length) group.add(new THREE.Group().add(new THREE.Mesh(ball, material), new THREE.Mesh(line, material)));
      group.children.forEach((mark, i) => {
        const hand = hands[i];
        mark.visible = !!hand; if (!hand) return;
        hand.at.decompose(mark.position, mark.quaternion, mark.scale); if (hand.holding) mark.scale.setScalar(1.6);
      });
    },
    dispose() { ball.dispose(); line.dispose(); material.dispose(); },
  };
}

/** The page's animation frames. Followed (on a browser that can show a headset), every request is known until it has run,
 *  also one made before the headset started; taken (while the headset shows the page), what waits runs at the start of
 *  each headset frame; given back, the page's own frames again, and what waits runs at once. */
const frames = (() => {
  const waiting = new Map<number, FrameRequestCallback>();
  let followed = false, taken = false, next = 0;
  let ownCancel = (_id: number) => {};
  const follow = () => {
    if (followed) return;
    followed = true;
    const ownRequest = window.requestAnimationFrame.bind(window);
    ownCancel = window.cancelAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb: FrameRequestCallback) => {
      if (taken) { const id = -++next; waiting.set(id, cb); return id; }
      const id = ownRequest((t) => { waiting.delete(id); cb(t); });
      waiting.set(id, cb);
      return id;
    };
    window.cancelAnimationFrame = (id: number) => { waiting.delete(id); if (id > 0) ownCancel(id); };
  };
  const run = (time: number) => {
    const due = [...waiting.values()]; waiting.clear();
    for (const cb of due) { try { cb(time); } catch (e) { console.error(e); } }
  };
  return {
    follow, run,
    take() { follow(); taken = true; for (const id of waiting.keys()) if (id > 0) ownCancel(id); },
    give() { taken = false; run(performance.now()); },
  };
})();

/** While the headset shows the page: a drawing into a render target of the page's own is made as without a headset (with
 *  the camera it is given, not the headset's eyes; three.js would use those). A drawing for the page's canvas goes to the
 *  headset in a headset frame (`into`, its target), and is skipped between them (the headset draws every frame anyway). */
function guardRenders(renderer: THREE.WebGLRenderer) {
  const own = renderer.render;
  const guard = {
    into: null as THREE.WebGLRenderTarget | null,
    release() { renderer.render = own; },
  };
  renderer.render = function (scene: THREE.Object3D, camera: THREE.Camera) {
    const target = renderer.getRenderTarget() as (THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }) | null;
    if (target && !target.isXRRenderTarget) {
      const xr = renderer.xr.enabled;
      renderer.xr.enabled = false;
      try { own.call(renderer, scene, camera); } finally { renderer.xr.enabled = xr; }
      return;
    }
    if (!guard.into) return;
    if (target !== guard.into) renderer.setRenderTarget(guard.into);
    own.call(renderer, scene, camera);
  };
  return guard;
}
