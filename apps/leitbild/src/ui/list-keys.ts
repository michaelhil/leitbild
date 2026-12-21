// Arrow-key movement through a search field and the rows below it (the people list).

/** The row to focus for a key, from `index` (-1 is the search field) among `count` rows; null leaves focus alone. */
export const listKeyTarget = (key: string, index: number, count: number): number | null => {
  if (count === 0) return null
  if (key === 'ArrowDown') return index < 0 ? 0 : Math.min(index + 1, count - 1)
  if (key === 'ArrowUp') return index <= 0 ? 0 : index - 1
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
