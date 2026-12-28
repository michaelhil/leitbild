<script lang="ts">
  import type { Named } from '@leitbild/scenario'
  import type { PanelGiven } from '../../panel.ts'
  import { decimalsOf, inWords, specOf } from '../../visuals.ts'
  import ActionForm from '../ActionForm.svelte'

  /** The panel of a visual that names no code: what `shows` follows, and a form for `action` that begins with what is so now. */
  const { held, definition, visual, follows, request }: PanelGiven = $props()
  const action = $derived(typeof visual.action === 'string' ? visual.action : undefined), sent = $derived(Object.keys((action === undefined ? undefined : definition.actions?.[action]?.with) ?? {}))
  // What the form says already is not said twice.
  const rows = $derived(Object.entries((visual.shows ?? {}) as Named<string>).filter(([name]) => name !== 'points' && !sent.includes(name)))
</script>

{#if rows.length > 0}
  <dl class="rows">{#each rows as [name, of] (name)}<div><dt title={specOf(definition, of)?.means}>{name}</dt><dd>{inWords(follows[name], specOf(definition, of)?.unit, decimalsOf(visual, name))}</dd></div>{/each}</dl>
{/if}
{#if action !== undefined}<ActionForm {action} spec={definition.actions?.[action]} now={follows} request={(name, data) => request(held.name, name, data)} />{/if}
