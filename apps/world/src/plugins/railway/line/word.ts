const LETTERS: Readonly<Record<string, string>> = { æ: 'ae', ø: 'o', đ: 'd', ŋ: 'n', ŧ: 't' }
/** A name as the word a scene calls a station by: Ås is as, Oslo S is oslo-s; and a track's number as it stands in ids: 2A is 2a. */
export const wordOf = (name: string): string => name.toLowerCase().replace(/[æøđŋŧ]/g, letter => LETTERS[letter]!).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
