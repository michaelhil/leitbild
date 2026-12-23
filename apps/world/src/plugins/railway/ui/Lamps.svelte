<script lang="ts">
  // The lamps of a signal as they look beside a Norwegian line. Their red, yellow and green are the lamps' own colours, a
  // picture of the thing and no alert of ours; the words beside them say the same.
  import type { Aspect, DistantAspect } from '../engine/interlocking.ts'
  const { main, distant }: { main: { readonly label: string; readonly kind: 'entry' | 'exit'; readonly aspect: Aspect; readonly size: number } | null; distant: { readonly label: string; readonly aspect: DistantAspect } | null } = $props()
  /** A signal far off is drawn small and grows as the train comes nearer; never so small that its lamps cannot be told apart. */
  const scale = $derived(main === null ? 1 : 0.36 + 0.64 * main.size)
  const says = { stop: 'Stop', reduced: 'Proceed at reduced speed', proceed: 'Proceed' } as const
  const expects = { dark: 'Dark', 'expect-stop': 'Expect stop', 'expect-reduced': 'Expect reduced speed', 'expect-proceed': 'Expect proceed' } as const
</script>

<div class="lamps">
  <figure>
    <span class="view"><svg viewBox="0 0 44 104" width={44 * scale} height={104 * scale} aria-hidden="true">
      <rect class="board" x="4" y="2" width="36" height="98" rx="16" />
      {#if main !== null}
        <circle class="lamp" class:green={main.aspect !== 'stop'} cx="22" cy="21" r="10" />
        <circle class="lamp" class:red={main.aspect === 'stop'} class:blinks={main.aspect === 'stop' && main.kind === 'entry'} cx="22" cy="51" r="10" />
        <circle class="lamp" class:green={main.aspect === 'proceed'} cx="22" cy="81" r="10" />
      {/if}
    </svg></span>
    <figcaption>{#if main === null}No main signal in sight{:else}<strong>{says[main.aspect]}</strong><br />{main.label}{/if}</figcaption>
  </figure>
  <figure>
    <svg viewBox="0 0 44 74" width="44" height="74" aria-hidden="true">
      <rect class="board" x="4" y="2" width="36" height="70" rx="16" />
      {#if distant !== null}
        <circle class="lamp blinks" class:yellow={distant.aspect === 'expect-stop' || distant.aspect === 'expect-reduced'} cx="22" cy="21" r="10" />
        <circle class="lamp blinks" class:green={distant.aspect === 'expect-proceed' || distant.aspect === 'expect-reduced'} cx="22" cy="52" r="10" />
      {/if}
    </svg>
    <figcaption>{#if distant === null}No distant signal in sight{:else}<strong>{expects[distant.aspect]}</strong><br />for {distant.label}{/if}</figcaption>
  </figure>
</div>

<style>
  .lamps { --lamp-red: #ff3b30; --lamp-yellow: #ffc400; --lamp-green: #25d366; --lamp-board: #14171a; --lamp-out: #343a40; display: flex; gap: 20px; }
  figure { display: flex; align-items: center; gap: 10px; margin: 0; min-width: 190px; min-height: 106px; }
  .view { display: grid; width: 44px; height: 104px; place-items: center; }
  .board { fill: var(--lamp-board); }
  .lamp { fill: var(--lamp-out); }
  .red { fill: var(--lamp-red); } .yellow { fill: var(--lamp-yellow); } .green { fill: var(--lamp-green); }
  .blinks { animation: blinks 1s steps(1) infinite; }
  @keyframes blinks { 50% { fill: var(--lamp-out); } }
  @media (prefers-reduced-motion: reduce) { .blinks { animation: none; } }
</style>
