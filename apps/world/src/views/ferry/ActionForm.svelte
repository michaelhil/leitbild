<script lang="ts">
  import type { ActionSpec, Data, Named } from '@leitbild/scenario'

  /** One action as a definition says it: a button, and a field for each data sent with it. */
  const { action, spec, request }: { readonly action: string; readonly spec: ActionSpec | undefined; readonly request: (action: string, sent?: Named<Data>) => Promise<unknown> } = $props()
  const fields = $derived(Object.entries(spec?.with ?? {}))
  let typed = $state<Record<string, string | boolean>>({}), asked = $state(false)
  const sent = (): Named<Data> => Object.fromEntries(fields.flatMap(([name, says]): [string, Data][] => {
    const data = typed[name]
    if (data === undefined || data === '') return []
    return [[name, says.sort === 'number' || typeof says.is === 'number' ? Number(data) : data]]
  }))
  const go = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    asked = true
    try { await request(action, fields.length === 0 ? undefined : sent()) } finally { asked = false }
  }
</script>

<form onsubmit={go}>
  {#each fields as [name, says] (name)}
    <label title={says.means}>{name}{says.unit === undefined ? '' : `, ${says.unit}`}
      {#if says.sort === 'true or false' || typeof says.is === 'boolean'}<input type="checkbox" onchange={event => { typed[name] = event.currentTarget.checked }} />
      {:else if says.sort === 'number' || typeof says.is === 'number'}<input type="number" step="any" min={says.limits?.[0]} max={says.limits?.[1]} oninput={event => { typed[name] = event.currentTarget.value }} />
      {:else}<input type="text" oninput={event => { typed[name] = event.currentTarget.value }} />{/if}
    </label>
  {/each}
  <button title={spec?.means} disabled={asked}>{action}</button>
</form>

<style>
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
  label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); }
  input { width: 8em; } input[type='checkbox'] { width: 20px; }
</style>
