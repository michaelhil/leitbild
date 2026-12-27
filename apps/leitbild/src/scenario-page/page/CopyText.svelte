<script lang="ts">
  /** A text to be sent on: shown whole, and copied by a button. */
  const { label, text, rows = 2 }: { readonly label: string; readonly text: string; readonly rows?: number } = $props()
  let place = $state<HTMLTextAreaElement>(), copied = $state<string>()
  const copy = async (): Promise<void> => {
    // A browser gives the clipboard on a safe address only: elsewhere the text is chosen, to be copied by hand.
    try { await navigator.clipboard.writeText(text); copied = text } catch { place?.select() }
  }
</script>

<label>{label} <textarea readonly {rows} bind:this={place} value={text}></textarea></label>
<button type="button" onclick={copy}>{copied === text ? 'Copied' : 'Copy'}</button>

<style>label { display: grid; gap: 4px; } textarea { width: 100%; resize: vertical; font-family: ui-monospace, Consolas, monospace; font-size: 12px; overflow-wrap: anywhere; } button { justify-self: start; }</style>
