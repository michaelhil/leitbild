<script lang="ts">
  import { type Data, type Spec, sortOf } from '@leitbild/scenario'
  import { amongOf, endsBeside, inChoice, itemsIn, listAs, unitBeside } from './changes.ts'

  /** A list in a form: a field for each item, one to add and one to take away. `text`: the list as the form holds it, and nothing where nobody
   *  touched it: then it is not sent. An empty list is sent, and may mean something else than none: so a person can say it, and sees it. */
  const { name, says, text, types }: { readonly name: string; readonly says: Spec; readonly text: string; readonly types: (text: string) => void } = $props()
  const items = $derived(itemsIn(text)), sort = $derived((sortOf(says) as readonly [string])[0]), ofOne = $derived<Spec>({ ...says, sort: sort as 'text' }), among = $derived(amongOf(ofOne))
  const put = (at: number, to: string): void => types(listAs(items.map((item, i) => (i === at ? to : item))))
</script>

<fieldset title={says.means}>
  <legend>{[`${name}${unitBeside(says)}`, ...endsBeside(says)].join(', ')}</legend>
  {#each items as item, i (i)}
    <div>
      {#if among !== undefined}<select aria-label="{name}, {i + 1}" value={item} onchange={event => put(i, event.currentTarget.value)}><option value=""></option>{#each among as one (one)}<option value={one}>{inChoice(ofOne, one)}</option>{/each}</select>
      {:else}<input aria-label="{name}, {i + 1}" type={sort === 'number' ? 'number' : 'text'} step="any" min={says.limits?.[0]} max={says.limits?.[1]} value={item} oninput={event => put(i, event.currentTarget.value)} />{/if}
      <button type="button" aria-label="Take {name}, {i + 1} away" title="Take it away" onclick={() => types(listAs(items.filter((_, at) => at !== i)))}>×</button>
    </div>
  {/each}
  <button type="button" onclick={() => types(listAs([...items, '']))}>Add</button>
  {#if text === ''}<button type="button" title="Says that the list is empty. Left as it is, nothing is said of it." onclick={() => types(listAs([]))}>None</button>
  {:else if items.length === 0}<span role="status">none</span><button type="button" onclick={() => types('')}>Leave it out</button>{/if}
</fieldset>

<style>
  fieldset { display: flex; flex-wrap: wrap; align-items: end; gap: 4px 6px; min-width: 0; margin: 0; padding: 2px 6px 6px; border: 1px solid var(--edge); border-radius: 5px; } legend { padding: 0 4px; font-size: 12px; color: var(--quiet); }
  span { align-self: center; font-size: 12px; }
  div { display: flex; } input { width: 8em; border-radius: 5px 0 0 5px; } div button { padding: 4px 9px; border-left: 0; border-radius: 0 5px 5px 0; } select { max-width: 12em; border-radius: 5px 0 0 5px; }
</style>
