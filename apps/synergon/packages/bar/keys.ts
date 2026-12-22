/** A visitor's keys, picture by picture. The browser says when a key goes down or up, the page asks once a picture: a key changes at most once
 *  from one picture to the next, in the order it was pressed, so a tap shorter than a picture still shows in one, and two taps as two. */
export class Keys {
  private shown = new Set<string>(); private next = new Map<string, boolean[]>();
  private say(k: string, down: boolean) { const q = this.next.get(k) ?? []; if ((q.at(-1) ?? this.shown.has(k)) === down) return; q.push(down); this.next.set(k, q); }
  add(k: string) { this.say(k, true); }
  delete(k: string) { this.say(k, false); }
  clear() { this.shown.clear(); this.next.clear(); }
  /** The keys down in this picture. */
  picture(): ReadonlySet<string> {
    for (const [k, q] of this.next) { if (q.shift()) this.shown.add(k); else this.shown.delete(k); if (!q.length) this.next.delete(k); }
    return new Set(this.shown);
  }
}
