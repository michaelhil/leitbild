/** The sizes of type for the numbers beside a drawing, in pixels, the largest first. */
export const SIZES = [14, 13, 12, 11, 10] as const

/** The largest type with which the numbers stand in the room there is: nobody goes on below on a screen, so a row that does not fit there is never read.
 *  Where not even the smallest does, it is the smallest, and the frame goes on below. */
export const typeThatFits = (highAt: (size: number) => number, room: number): number => SIZES.find(size => highAt(size) <= room) ?? SIZES.at(-1)!

/** Keeps the numbers in the height of what they stand in, while they stand beside the drawing; above it they take the height they need. */
export const fitted = (numbers: HTMLElement): { readonly destroy: () => void } => {
  const around = numbers.parentElement!, fit = (): void => {
    const beside = getComputedStyle(around).gridTemplateColumns.split(' ').length > 1
    const highAt = (size: number): number => { numbers.style.fontSize = `${size}px`; return numbers.offsetHeight }
    numbers.style.fontSize = `${beside ? typeThatFits(highAt, around.clientHeight) : SIZES[0]}px`
  }
  const seen = new ResizeObserver(fit)
  seen.observe(around); seen.observe(numbers)
  return { destroy: () => seen.disconnect() }
}
