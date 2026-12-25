import { RAILWAY_EDITION, railwayOf, readFile } from '../country/source.ts'
import { createLines } from './lines.ts'

/** The lines of this server: scenes and the runs in them share what has been cut. */
export const publishedLines = createLines(RAILWAY_EDITION, () => railwayOf(readFile()))
