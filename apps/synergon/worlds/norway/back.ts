// Whoever comes back to a page that was out of sight: the browser asks a hidden page for no pictures, so nothing is built round what goes on without it, such as
// a train that somebody rides. The first picture after it waits until the land round the new place stands, as it does after a go (./visit.ts).

/** ms without a picture after which the page counts as having been out of sight. */ export const AWAY = 1000;
/** Asked once a picture, before it is drawn. */
export class Back {
  private waits = false;
  constructor(/** Whether what is near the eye stands. */ private readonly stands: () => boolean, /** The picture is held back from now on, or goes on. */ private readonly hold: (held: boolean) => void) {}
  /** Whether this picture may be drawn. `since`: ms since the last one. */
  may(since: number) {
    if (!this.waits && since <= AWAY) return true; const ready = this.stands();
    if (this.waits === ready) { this.waits = !ready; this.hold(!ready); } return ready;
  }
  /** Somebody goes elsewhere: that waits for itself. */
  leave() { this.waits = false; }
}
