<script lang="ts">
  /** How fast the time of the session passes: a button for each speed, with the one in force marked. */
  const { speed, limit, sets }: {
    /** The one in force; undefined where this agent has not been told it. */
    readonly speed: number | undefined
    readonly limit: number | undefined; readonly sets: (speed: number) => unknown
  } = $props()
  /** One that is in force and none of the usual ones has a button too. */
  const speeds = $derived([...new Set([0, 1, 10, 60, ...(speed === undefined ? [] : [speed])])].filter(each => each <= (limit ?? Infinity)).sort((a, b) => a - b))
</script>

<div role="group" aria-label="Speed"><span class="quiet">Speed</span>{#each speeds as each (each)}<button type="button" aria-pressed={each === speed} onclick={() => { if (each !== speed) void sets(each) }}>{each === 0 ? 'stands' : `× ${each}`}</button>{/each}</div>

<style>
  div { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; } button { padding: 4px 9px; font-variant-numeric: tabular-nums; }
  [aria-pressed='true'] { border-color: var(--accent); background: var(--accent); color: var(--panel); }
</style>
