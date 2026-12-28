<script lang="ts">
  import { type Views, otherView, readAddress } from './address.ts'

  /** The link from the view that shows to the other one. `seenIn`: what the address of the view in the frame says now. */
  const { session, view, views, role, seenIn }: { readonly session: string; readonly view: string; readonly views: Views; readonly role: string; readonly seenIn: () => string | undefined } = $props()
  const other = $derived(otherView(views, { view, session, role }))
  /** Another role may have been taken in the view since, or this one left: the link goes with the one the view says when it is pressed. */
  const follow = (event: MouseEvent & { readonly currentTarget: HTMLAnchorElement }): void => {
    const now = seenIn()
    if (now !== undefined) event.currentTarget.href = otherView(views, { view, session, role: readAddress(now).role }).address
  }
</script>

<a href={other.address} onclick={follow}>{other.words}</a>
