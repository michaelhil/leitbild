// Numbers, sizes and lengths of time in words, for whoever reads.

export const numberInWords = (is: number): string => is.toLocaleString(undefined, { maximumFractionDigits: 1 })
export const counted = (is: number, one: string): string => `${numberInWords(is)} ${one}${is === 1 ? '' : 's'}`

const SIZES = ['kB', 'MB', 'GB', 'TB']
/** 1 kB is 1,000 bytes, and 1 MB 1,000 kB. */
export const bytesInWords = (bytes: number): string => {
  if (bytes < 1000) return counted(bytes, 'byte')
  let is = bytes / 1000, size = 0
  // What would be written as 1,000 of one is 1 of the next.
  while (Math.round(is * 10) >= 10_000 && size < SIZES.length - 1) is /= 1000, size += 1
  return `${numberInWords(is)} ${SIZES[size]}`
}

const LENGTHS = [[24 * 3600, 'day'], [3600, 'hour'], [60, 'minute']] as const
/** A length of time, exactly: in the largest of these that counts it whole. */
export const secondsInWords = (seconds: number): string => {
  const [long, name] = LENGTHS.find(([each]) => seconds >= each && seconds % each === 0) ?? ([1, 'second'] as const)
  return counted(seconds / long, name)
}
/** How long ago a real time was, roughly. `now`: milliseconds since 1970. */
export const agoInWords = (time: string, now: number): string => {
  const seconds = (now - Date.parse(time)) / 1000, found = LENGTHS.find(([each]) => seconds >= each)
  return found === undefined ? 'just now' : `${counted(Math.floor(seconds / found[0]), found[1])} ago`
}
