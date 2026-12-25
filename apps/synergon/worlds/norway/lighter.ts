// What is drawn finely near the eye and more lightly from a distance: a component's two models (asset contract, section 12: the lighter one has the
// same frames and joints), of which the renderer shows the one that fits, in every picture. Any component whose release has a `lightUrl` can be drawn so.
import * as THREE from "three";

/** m from the eye: from here on the lighter one is shown. Nearer, its dark windows and plain wheels are seen (pictures side by side at 12, 30 and 60 m). */
export const LIGHT_FROM = 40;
/** Both in one place; back to the full one a tenth nearer, so that a vehicle that keeps its distance does not change to and fro. */
export function near(full: THREE.Object3D, light: THREE.Object3D, /** m from its middle to its end: the distance is from there, or a ship would be the lighter one under the eye of who stands on it. */ half = 0): THREE.LOD { return new THREE.LOD().addLevel(full, 0).addLevel(light, LIGHT_FROM + half, .1); }
