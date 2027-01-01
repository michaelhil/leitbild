<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { saidBy } from './messages.ts'

  /** What an answer says to whoever reads. Where a limit stands in the way, the way to all limits stands beside it: none is hidden. */
  const { answer }: { readonly answer: Answer } = $props()
</script>

{saidBy(answer)}{#if !answer.done && answer.because === 'limit'}{' '}<a href={writeAddress({ limits: true })}>All limits</a>{/if}
