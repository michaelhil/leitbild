<script lang="ts">
  import { marked } from 'marked'
  import CopyText from './CopyText.svelte'
  import { refusedBy } from './messages.ts'

  /** The guide as every AI is given it, and the way to let an AI in: it comes for this person, with a proof of its own (84). */
  const { guide, lettingIn, tools, ask }: { readonly guide: string; readonly lettingIn: string; readonly tools: string | undefined; readonly ask: (address: string, how?: RequestInit) => Promise<Response> } = $props()
  let text = $state<string>(), wrong = $state<string>(), name = $state(''), task = $state<string>(), header = $state<string>()
  $effect(() => { void fetch(guide).then(async back => { if (back.ok) text = await back.text(); else wrong = 'The guide is not to be had now.' }, () => { wrong = 'The guide is not to be had now.' }) })
  const letIn = async (submitted: SubmitEvent): Promise<void> => {
    submitted.preventDefault()
    const said = await ask(`${lettingIn}/ai`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: name.trim() }) })
      .then(back => back.json(), () => undefined) as { readonly done?: boolean; readonly name?: string; readonly proof?: string; readonly why?: string; readonly instead?: string } | undefined
    if (said?.done === true) wrong = undefined, header = tools === undefined ? undefined : `${new URL(tools, location.href).href}\nAuthorization: Bearer ${said.proof}`, task = `Read ${new URL(guide, location.href).href} whole, with curl. There you are the agent "ai ${said.name}". Your proof, for at most one day: ${said.proof}`
    else task = header = undefined, wrong = said === undefined ? 'The server did not answer.' : refusedBy(said)
  }
</script>

<main>
  <section aria-labelledby="let-in">
    <h1 id="let-in">Let an AI in</h1>
    <p>An AI looks and requests as you do. It comes for you: it may do outside a session what you may, and what it keeps lies under your name. Give it a name, and give it the text you get.</p>
    <form onsubmit={letIn}><label>Its name <input required maxlength="30" placeholder="ada" autocapitalize="none" bind:value={name} /></label> <button class="first">Let it in</button></form>
    {#if task !== undefined}<CopyText label="Text for the AI. Whoever has it is taken for this AI: send it to nobody else." text={task} rows={5} />{/if}
    {#if header !== undefined}<CopyText label="Or, for a program that speaks MCP: its address, and the header it sends. It holds for at most one day." text={header} rows={4} />{/if}
    {#if wrong !== undefined}<p class="wrong" role="alert">{wrong}</p>{/if}
  </section>
  <!-- The guide is a file of this repository, and nothing that an agent wrote is in it. -->
  {#if text !== undefined}<article>{@html marked.parse(text, { async: false })}</article>{:else if wrong === undefined}<p role="status">Looking …</p>{/if}
</main>

<style>
  main { display: grid; align-content: start; gap: 32px; width: 100%; max-width: 820px; margin: 0 auto; padding: 32px 16px 48px; } section { display: grid; gap: 12px; padding: 20px; border: 1px solid var(--lb-line); border-radius: 12px; background: var(--lb-surface); }
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 10px; } form label { display: grid; gap: 4px; }
  article { min-width: 0; overflow-wrap: anywhere; } article :global(:is(h1, h2)) { margin: 1.4em 0 .5em; } article :global(:is(p, ul, ol, pre)) { margin: .6em 0; } article :global(:is(ul, ol)) { padding-left: 1.4em; list-style: revert; }
  article :global(pre) { overflow: auto; padding: 12px; border-radius: 8px; background: var(--lb-brand-900); color: var(--lb-on-dark); font-size: 12.5px; } article :global(code) { font-family: ui-monospace, Consolas, monospace; font-size: .92em; }
</style>
