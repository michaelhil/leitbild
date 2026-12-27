/**
 * An OpenBridge element's own events, heard on the element itself. Svelte hears some events, `change` among them, at the
 * root of the page, and OpenBridge's slider sends them so that they never get there.
 */
type Handlers = Readonly<Record<string, (event: Event) => void>>
export const listen = (node: HTMLElement, handlers: Handlers) => {
  let current = handlers
  const heard = (event: Event): void => current[event.type]?.(event), names = Object.keys(handlers)
  for (const name of names) node.addEventListener(name, heard)
  return {
    update: (next: Handlers) => { current = next },
    destroy: () => { for (const name of names) node.removeEventListener(name, heard) },
  }
}
