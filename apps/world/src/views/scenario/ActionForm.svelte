<script lang="ts">
  import { type ActionSpec, type Data, type Named, type Spec, sortOf } from '@leitbild/scenario'

  /** One action as a definition says it: a button, and a field for each data sent with it. `now`: what a field begins with. */
  const { action, spec, now = {}, request }: {
    readonly action: string; readonly spec: ActionSpec | undefined; readonly now?: Named<Data>; readonly request: (action: string, sent?: Named<Data>) => Promise<unknown>
  } = $props()
  const fields = $derived(Object.entries(spec?.with ?? {}))
  let typed = $state<Record<string, string>>({}), asked = $state(false), wrong = $state<string>()
  const chosen = (says: Spec): readonly string[] | undefined => (says['one of'] !== undefined ? says['one of'].map(String) : sortOf(says) === 'true or false' ? ['yes', 'no'] : undefined)
  const written = (data: Data | undefined): string => (data === undefined || data === null ? '' : typeof data === 'boolean' ? (data ? 'yes' : 'no') : typeof data === 'object' ? JSON.stringify(data) : String(data))
  /** What was typed, as data of the sort that is sent. Lists and data with names are typed as JSON; whether it fits, the session says. */
  const read = (text: string, says: Spec): Data => {
    const sort = sortOf(says)
    return sort === 'number' ? Number(text) : sort === 'true or false' ? text === 'yes' : sort === 'text' || sort === 'name' ? text : JSON.parse(text) as Data
  }
  const go = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    wrong = undefined
    const sent: { [name: string]: Data } = {}
    for (const [name, says] of fields) {
      const text = typed[name] ?? written(now[name])
      if (text !== '') try { sent[name] = read(text, says) } catch { wrong = `What stands under ${name} is not JSON.`; return }
    }
    asked = true
    try { await request(action, fields.length === 0 ? undefined : sent); typed = {} } finally { asked = false }
  }
</script>

<form onsubmit={go}>
  {#each fields as [name, says] (name)}
    {@const among = chosen(says)}{@const text = typed[name] ?? written(now[name])}
    <label title={says.means}>{name}{says.unit === undefined ? '' : `, ${says.unit}`}
      {#if among !== undefined}<select value={text} onchange={event => { typed[name] = event.currentTarget.value }}><option value=""></option>{#each among as one (one)}<option>{one}</option>{/each}</select>
      {:else if sortOf(says) === 'number'}<input type="number" step="any" min={says.limits?.[0]} max={says.limits?.[1]} value={text} oninput={event => { typed[name] = event.currentTarget.value }} />
      {:else}<input type="text" value={text} oninput={event => { typed[name] = event.currentTarget.value }} />{/if}
    </label>
  {/each}
  <button title={spec?.means} disabled={asked}>{action}</button>
  {#if wrong !== undefined}<span class="wrong" role="alert">{wrong}</span>{/if}
</form>

<style>
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
  label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); }
  input { width: 8em; }
</style>
