<script lang="ts">
  import type { Answer } from '@leitbild/scenario'
  import { writeAddress } from './address.ts'
  import { type Kept, type Messages, takeAway } from './messages.ts'

  /** What this agent kept: to start a copy of it, or to take it away (70, 88). */
  const { messages, kept, answered }: { readonly messages: Messages; readonly kept: readonly Kept[]; readonly answered: (answer: Answer) => Promise<void> } = $props()
  let asks = $state<string>()
  const away = async (name: string): Promise<void> => {
    asks = undefined
    await answered(await takeAway(messages, name))
  }
</script>

<section aria-labelledby="kept">
  <h2 id="kept">What you kept</h2>
  <ul>
    {#each kept as { name, means } (name)}
      {@const called = name.split('/').at(-1)}
      <li><div><b><a href={writeAddress({ scenario: name })}>{called}</a></b><p class="quiet">{means}</p></div>
        <div>{#if asks === name}It is not brought back. <button type="button" onclick={() => away(name)}>Take it away</button> <button type="button" onclick={() => { asks = undefined }}>No</button>
          {:else}<button type="button" aria-label="Take away {called}" onclick={() => { asks = name }}>Take away …</button>{/if}</div></li>
    {/each}
  </ul>
</section>

<style>
  section, ul { display: grid; gap: 10px; } li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 20px; padding: 12px 16px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); }
  li p { font-size: 13px; }
</style>
