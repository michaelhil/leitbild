/** What has just come to stand in a column is brought into sight, where it came below or above its edge: a person who pressed something sees what came of
 *  it. For `use:` in a page. */
export const intoView = (node: Pick<HTMLElement, 'scrollIntoView'>): void => { node.scrollIntoView({ block: 'nearest' }) }
