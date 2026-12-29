<script lang="ts">
  import type { Snippet } from 'svelte'
  import { type LineSeen, type Train, clockAt, lateInWords, sectionIn } from './line-seen.ts'

  /** The trains of a line: where each is, who drives it and where it is expected next. `order`: what may be requested of one, where something may. */
  const { seen, now, date, order }: { readonly seen: LineSeen; readonly now: number; readonly date: string | undefined; readonly order?: Snippet<[Train]> } = $props()
</script>

<table>
  <thead><tr><th>Train</th><th>Where</th><th>Driven</th><th>Next, expected</th>{#if order !== undefined}<th></th>{/if}</tr></thead>
  <tbody>
    {#each seen.trains as train (train.id)}
      <tr>
        <td><strong>{train.label}</strong> {train.direction === 'down' ? '→' : '←'}</td>
        <td>{train.trouble ?? (train.section === null ? 'not here yet' : sectionIn(seen, train.section))}</td>
        <td>{train.driven}{train.waits ? ', told to wait' : ''}</td>
        <td>{#each train.expected.slice(0, 3) as stop (stop.station)}<div>{stop.station} {clockAt(stop.expected, date, now)}{#if stop.due !== null}{' '}<span class="quiet">({lateInWords(stop)})</span>{/if}</div>{:else}<span class="quiet">nothing further</span>{/each}</td>
        {#if order !== undefined}<td>{@render order(train)}</td>{/if}
      </tr>
    {/each}
  </tbody>
</table>

<style>
  table { width: 100%; margin-bottom: 10px; border-collapse: collapse; }
  th { text-align: left; color: var(--quiet); font-weight: 500; } td { border-top: 1px solid var(--edge); } td, th { padding: 4px 8px 4px 0; vertical-align: top; }
</style>
