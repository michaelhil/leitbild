import { mount, unmount, type Component } from 'svelte'
import type { ViewHost } from './embed/view-host.ts'
import ComponentWindow from './ComponentWindow.svelte'

/** The least room, in screen px, the window is worth opening in; a card in less keeps only its link to the component's page. */
export const COMPONENT_WINDOW_ROOM = { width: 480, height: 480 } as const

export interface ComponentWindowContent {
  /** The shared component, by its id in the library. */
  readonly component: string
  /** What this one is called here. */
  readonly name: string
  /** What is shown beside the model: this one's own numbers, drawn by whoever knows them. */
  // Any component that draws them: what its props are is between it and the card that names both.
  readonly beside?: { readonly component: Component<any>; readonly props: Record<string, unknown> }
  /** A display in a window of its own: it says what part of its page is seen, and when it is put away; it hears that its picture is covered. */
  readonly host?: Pick<ViewHost, 'subscribe' | 'reportCovered'>
}

/**
 * Opens a component's 3D model in a window over the page. It belongs to the
 * page, not to the card that opened it: a card closes as soon as the frame in
 * the window takes the focus.
 */
export const openComponentWindow = (content: ComponentWindowContent): void => {
  const opened = mount(ComponentWindow, { target: document.body, props: { ...content, onclosed: () => { void unmount(opened) } } })
}
