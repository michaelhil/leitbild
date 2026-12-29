<script lang="ts">
  import { STATUSES, type Status } from './safety-status.ts'

  /** How a safety function stands, in its word, its sign and its colour. Good is quiet, and what asks for attention is loud. */
  const { status }: { readonly status: Status } = $props()
</script>

<span class="status {status}"><span aria-hidden="true">{STATUSES[status].sign}</span> {STATUSES[status].word}</span>

<style>
  .status { padding: 1px 8px; border: 1px solid var(--edge); border-radius: 5px; font-size: 12px; font-weight: 700; white-space: nowrap; }
  .green > span { color: #15803d; }
  .yellow { border-color: #a16207; background: #facc15; color: #1c1917; }
  .orange { border-color: #c2410c; background: #c2410c; color: #fff; }
  .red { border-color: #b91c1c; background: #b91c1c; color: #fff; }
  .unknown { border-color: #64748b; background: #e2e8f0; color: #334155; }
  .not-monitored { border-style: dashed; color: var(--quiet); }
</style>
