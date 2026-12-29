<script lang="ts">
  /** The picture from inside a vehicle, beside the view: the page of another site in a frame, which is given a proof of the same person (for-frames.ts). */
  const { address, share, sized, closes }: {
    readonly address: string
    /** How much of the width it has, in hundredths, and what sets that. */
    readonly share: number; readonly sized: (share: number) => void
    readonly closes: () => void
  } = $props()
</script>

<section aria-label="The picture from inside">
  <div class="bar">
    <label>Width <input type="range" min="25" max="75" step="1" value={share} oninput={event => sized(event.currentTarget.valueAsNumber)} /></label>
    <button type="button" onclick={closes}>Close the picture</button>
  </div>
  <!-- A frame of its own for each address: "back" in the browser then leaves the page, and not the picture. -->
  {#key address}<iframe title="The picture from inside" src={address} allow="fullscreen; autoplay" onload={event => (event.currentTarget as HTMLIFrameElement).focus()}></iframe>{/key}
</section>

<style>
  section { display: grid; grid-template-rows: auto minmax(0, 1fr); min-width: 0; min-height: 0; border-left: 1px solid var(--lb-line); } iframe { width: 100%; height: 100%; border: 0; background: var(--lb-surface); }
  .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 12px; border-bottom: 1px solid var(--lb-line); background: var(--lb-surface); font-size: 13px; } .bar button { min-height: 28px; margin-left: auto; padding: 2px 10px; }
  label { display: flex; align-items: center; gap: 8px; } input { min-height: 28px; padding: 0; }
  @media (max-width: 1000px) { section { border-left: 0; } label { display: none; } }
</style>
