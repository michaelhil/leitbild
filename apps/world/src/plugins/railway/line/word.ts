const LETTERS: Readonly<Record<string, string>> = { æ: 'ae', ø: 'o', đ: 'd', ŋ: 'n', ŧ: 't' }
/** A name as the word a scene calls a station by: Ås is as, Oslo S is oslo-s; and a track's number as it stands in ids: 2A is 2a. */
export const wordOf = (name: string): string => name.toLowerCase().replace(/[æøđŋŧ]/g, letter => LETTERS[letter]!).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
/** A station's word. Where the map writes two names of one station, as in Bodø - Bådåddjo or Fauske / Fuossko, it is the first; its label keeps both. */
export const stationWordOf = (name: string): string => wordOf(name.split(/\s+[-–/]\s+/)[0]!)
