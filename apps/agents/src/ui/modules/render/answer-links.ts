// Where a link in an answer opens. The answer stands in the chat's frame: a page of Leitbild itself opens in the whole
// window, where its address and its controls are, and a page of another site in a tab of its own. A link within the answer
// (#…) and one that is no web page (mailto:) stay as they are.
export const aimLinks = (root: ParentNode, origin: string = window.location.origin): void => {
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    if (link.getAttribute('href')!.startsWith('#') || !/^https?:$/.test(link.protocol)) continue
    if (link.origin === origin) link.target = '_top'
    else { link.target = '_blank'; link.rel = 'noopener noreferrer' }
  }
}
