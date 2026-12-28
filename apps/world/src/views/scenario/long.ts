// A text that is long on the page is shown to a set height, with a button for all of it; and a text whose title stands apart. No page in it.

/** So many lines are shown of a long text, and no text is cut for fewer than `SPARE` lines more: the button would take their place. */
export const LINES = 12, SPARE = 4
export const isLong = (height: number, line: number): boolean => line > 0 && height > (LINES + SPARE) * line
/** A paragraph that begins with its title: the title is written between two stars on each side. */
export const titled = (text: string): { readonly title?: string; readonly text: string } => {
  const [, title, rest] = /^\*\*([^*]+)\*\*\s+([\s\S]+)$/.exec(text) ?? []
  return title === undefined || rest === undefined ? { text } : { title: title.replace(/[:.]$/, ''), text: rest }
}
