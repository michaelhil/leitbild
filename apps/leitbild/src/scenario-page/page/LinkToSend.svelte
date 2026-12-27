<script lang="ts">
  import { writeAddress } from './address.ts'
  import CopyText from './CopyText.svelte'
  import type { Role } from './scenarios.ts'

  /** A link for another person: this session, a role and this view. With no role that person chooses one. */
  const { session, view, roles }: { readonly session: string; readonly view: string; readonly roles: readonly Role[] } = $props()
  let role = $state('')
  const link = $derived(new URL(writeAddress({ session, ...(role === '' ? {} : { role }), view }), location.href).href)
</script>

<details>
  <summary>Link for another person</summary>
  <div>
    <label>Role <select bind:value={role}><option value="">they choose</option>{#each roles as each (each.name)}<option>{each.name}</option>{/each}</select></label>
    <CopyText label="Link" text={link} />
  </div>
</details>

<style>
  details { position: relative; } summary { padding: 4px 8px; cursor: pointer; }
  div { position: absolute; z-index: 1; right: 0; display: grid; gap: 10px; width: min(420px, 90vw); padding: 14px; border: 1px solid var(--lb-line-strong); border-radius: 10px; background: var(--lb-surface); box-shadow: 0 10px 28px rgb(20 32 25 / .18); } label { display: grid; gap: 4px; }
</style>
