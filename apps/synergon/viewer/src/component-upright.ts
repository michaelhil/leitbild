// A component that is a part of another's model leans there as it is built in (an injector in its cylinder head). On its own page it stands.
import * as THREE from "three";

const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
/** The turn that stands a part upright, for how it is turned in the scene (Y up; its own z is its axis): its lean goes, the way it faces stays. */
export function upright(turned: THREE.Quaternion): THREE.Quaternion {
  const own = FLAT.clone().invert().multiply(turned), yaw = new THREE.Euler().setFromQuaternion(own, "ZYX").z;
  return FLAT.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), yaw)).multiply(own.invert()).multiply(FLAT.clone().invert());
}
