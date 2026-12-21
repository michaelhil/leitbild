<script lang="ts">
  import AssistantLauncher from './AssistantLauncher.svelte'
  import { conversationTitle, openAssistantConversation, type WikiAssistantPage } from './assistant-handoff.ts'
  import { errorDiagnostic, plainErrorText } from './error-text.ts'

  let { page }: { page: WikiAssistantPage | null } = $props()

  // The launcher shows a thrown message as is: give it plain text, keep the code for the console.
  const ask = async (prompt: string): Promise<void> => {
    try {
      const handoff = await openAssistantConversation({
        text: prompt, origin: { kind: 'wiki', page }, title: conversationTitle('Wiki: ', prompt),
      }, { fetch: (input, init) => fetch(input, init) })
      location.assign(handoff.destination)
    } catch (cause) {
      console.error(errorDiagnostic(cause))
      throw new Error(plainErrorText(cause))
    }
  }
</script>

<AssistantLauncher submit={ask}>
  {#snippet details()}
    <p class="page-reference">A new conversation opens on the Assistant's page. Conversations are public: anyone can see them.</p>
    {#if page}
      <p class="page-reference">Includes a reference to <strong>{page.title}</strong>, at revision <code title={page.revision}>{page.revision.slice(0, 12)}</code>. The Assistant can read this page and follow links as needed.</p>
    {/if}
  {/snippet}
</AssistantLauncher>

<style>
  .page-reference { margin: 0; color: #5e695f; font-size: .8rem; line-height: 1.45; }
</style>
