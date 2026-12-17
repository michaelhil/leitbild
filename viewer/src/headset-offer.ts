// Whether this browser can show a page's 3D view in a headset: asked once a page, and only on a yes is the headset's own code
// (headset.ts) loaded. So a computer or a phone shows nothing new, and loads no more than this question.
import type { HeadsetOffer } from "./headset.ts";

let offers: Promise<HeadsetOffer[]> | undefined;
/** What this browser's headset can show, each a button of the page: virtual reality, and mixed reality where its cameras show
 *  the wearer's room. None where it cannot show virtual reality: a phone's camera view alone is not a headset; nor is an
 *  Android phone, which says yes because it fits into a cardboard holder (a headset's browser names itself "VR"). */
export const headsetOffers = () => offers ??= (async () => {
  const xr = navigator.xr, can = (mode: XRSessionMode) => xr!.isSessionSupported(mode);
  if (!xr || !isSecureContext || (/Android/.test(navigator.userAgent) && !/ VR /.test(navigator.userAgent)) || !(await can("immersive-vr"))) return [];
  return (await import("./headset.ts")).offers(await can("immersive-ar"));
})().catch(() => []);
