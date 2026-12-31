<script lang="ts">
  import type { ListedOwn } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'

  /** What this person kept last: to start a copy of it (70). */
  const { kept }: { readonly kept: readonly ListedOwn[] } = $props()
</script>

<section aria-labelledby="kept">
  <h2 id="kept">What you kept</h2>
  <ul>
    {#each kept as { name, means } (name)}
      <li><b><a href={writeAddress({ scenario: name })}>{name.split('/').at(-1)!.split('#')[0]}</a></b><p class="quiet">{means}</p></li>
    {/each}
  </ul>
</section>

<style>
  section, ul { display: grid; gap: 10px; } li { padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); }
  li p { font-size: 13px; }
</style>
