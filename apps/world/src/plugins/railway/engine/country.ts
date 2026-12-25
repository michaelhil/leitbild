/**
 * What is particular to a country, as numbers. Each says where it is from: `published` (a rule or page of the
 * infrastructure manager), `decided` (ours, plausible, no source for this line) or `reckoned` from the others.
 */
export interface Country {
  readonly id: string
  /** s, one set of points moves, locks and reports. decided */
  readonly pointsS: number
  /** s, from the order until the barriers are down. decided */
  readonly crossingClosesS: number
  readonly crossingOpensS: number
  /** s, a route taken back in front of a train stays locked. published: 90 s */
  readonly cancelS: number
  /** s from the first axle on the last section until the safety stretch is given back, by the length of that section. decided within the published 40 to 90 s */
  readonly safetyS: (sectionM: number) => number
  /** km/h over points set to the side where nothing else is said. published: 40 */
  readonly divergingKmh: number
  /** m, a train stops this far before a signal at stop. published: 20 */
  readonly stopsBeforeM: number
  /** m, how far off a lamp is told apart; the driver's desk shows it from there. decided */
  readonly sightM: number
  /** m between a distant signal and its main signal. The published table gives 1,220 to 1,376 for 130 km/h. */
  readonly distantM: number
  /** m a platform stands over the top of the rails, and from the middle of the track to its edge. published: 0.76 for new ones, which the map does not say of any; the edge is decided, a hand clear of the widest train */
  readonly platform: { readonly upM: number; readonly asideM: number }
  /** What it takes to change ends: s to close one cab and make the other ready, and m/s the driver walks along the train. Both decided. */
  readonly changesEnds: { readonly readyS: number; readonly walksMps: number }
  readonly trainStop: {
    /** m/s², the curve it holds a train to. decided */
    readonly curve: number
    /** s of warning before it brakes. decided */
    readonly warnS: number
    /** km/h it lets a train creep up to a red signal. decided */
    readonly creepKmh: number
    /** km/h over the speed allowed at which it slows the train by itself, until the train is down to that speed. decided */
    readonly overKmh: number
  }
  /** s without a hand on any control until the warning, and from there until it brakes. decided */
  readonly awake: { readonly quietS: number; readonly warnS: number }
}

export const norway: Country = {
  id: 'norway', pointsS: 6, crossingClosesS: 25, crossingOpensS: 8, cancelS: 90,
  safetyS: sectionM => sectionM > 600 ? 80 : 70,
  divergingKmh: 40, stopsBeforeM: 20, sightM: 600, distantM: 1_300, platform: { upM: 0.76, asideM: 1.7 },
  changesEnds: { readyS: 90, walksMps: 1.2 },
  trainStop: { curve: 0.9, warnS: 5, creepKmh: 30, overKmh: 10 },
  awake: { quietS: 60, warnS: 5 },
}

/** Numbers of a kind of train. The regional train's: see railway-library/regional-train/component.toml. */
export interface TrainKind {
  readonly id: string
  readonly label: string
  /** The shared component that describes it, as a picture of it is asked for. */
  readonly shows?: string
  readonly lengthM: number
  readonly massKg: number
  /** 1: how much heavier it feels when it speeds up, for its turning parts. */
  readonly turning: number
  readonly powerW: number
  readonly pullN: number
  readonly topKmh: number
  /** kN with km/h: standing, rolling, air. */
  readonly resistance: readonly [number, number, number]
  /** m/s² */
  readonly service: number
  readonly emergency: number
  /** s until the service brake holds in full, and the emergency brake. */
  readonly buildUpS: number
  readonly emergencyBuildUpS: number
}
