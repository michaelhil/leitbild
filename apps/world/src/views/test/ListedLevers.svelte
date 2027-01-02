<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import type { InHand } from '@leitbild/view'
  import Levers from '../Levers.svelte'

  /** Levers as the page of a session has them: in a panel of a list, which is taken away when its role ends. */
  const { there, hands = {}, ...rest }: { readonly there: readonly string[]; readonly hands?: Readonly<Record<string, InHand>> } & Partial<Pick<ComponentProps<typeof Levers>, 'hand'>> & Omit<ComponentProps<typeof Levers>, 'hand'> = $props()
</script>

{#each there as one (one)}<div><Levers {...rest} hand={hands[one] ?? rest.hand!} /></div>{/each}
