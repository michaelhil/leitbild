<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import Levers from '../Levers.svelte'

  /** Levers as the page of a session has them: in a panel of a list, which is taken away when its role ends. */
  const { there, ...rest }: { readonly there: readonly string[] } & Omit<ComponentProps<typeof Levers>, 'within'> = $props()
  let box = $state<HTMLElement>()
</script>

{#each there as one (one)}<div bind:this={box}><Levers {...rest} within={box} /></div>{/each}
