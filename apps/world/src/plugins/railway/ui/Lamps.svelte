<script lang="ts">
  // The lamps of a signal as they look beside a Norwegian line. Their red, yellow and green are the lamps' own colours, a
  // picture of the thing and no alert of ours; the words beside them say the same.
  import type { Aspect, DistantAspect } from '../engine/interlocking.ts'
  import { DISTANT_LAMPS, distantLamps, MAIN_LAMPS, mainLamps } from '../run/lamps.ts'
  /** `small`: over a picture, where both stand in one low line. */
  const { main, distant, small = false }: { small?: boolean; main: { readonly label: string; readonly kind: 'entry' | 'exit'; readonly aspect: Aspect; readonly size: number } | null; distant: { readonly label: string; readonly aspect: DistantAspect } | null } = $props()
  /** A signal far off is drawn small and grows as the train comes nearer; never so small that its lamps cannot be told apart. */
  const whole = $derived(small ? 0.58 : 1), scale = $derived(whole * (main === null ? 1 : 0.36 + 0.64 * main.size))
  const says = { stop: 'Stop', reduced: 'Proceed at reduced speed', proceed: 'Proceed' } as const
  const expects = { dark: 'Dark', 'expect-stop': 'Expect stop', 'expect-reduced': 'Expect reduced speed', 'expect-proceed': 'Expect proceed' } as const
</script>

<div class="lamps" class:small>
  <figure>
    <span class="view"><svg viewBox="0 0 44 104" width={44 * scale} height={104 * scale} aria-hidden="true">
      <rect class="board" x="4" y="2" width="36" height="98" rx="16" />
      {#if main !== null}
        {#each mainLamps(main.aspect, main.kind) as lamp, n (n)}<circle class="lamp {lamp === 'dark' ? '' : MAIN_LAMPS[n]}" class:blinks={lamp === 'blinks'} cx="22" cy={21 + 30 * n} r="10" />{/each}
      {/if}
    </svg></span>
    <figcaption>{#if main === null}No main signal in sight{:else}<strong>{says[main.aspect]}</strong><br />{main.label}{/if}</figcaption>
  </figure>
  <figure>
    <svg viewBox="0 0 44 74" width={44 * whole} height={74 * whole} aria-hidden="true">
      <rect class="board" x="4" y="2" width="36" height="70" rx="16" />
      {#if distant !== null}
        {#each distantLamps(distant.aspect) as lamp, n (n)}<circle class="lamp {lamp === 'dark' ? '' : DISTANT_LAMPS[n]}" class:blinks={lamp === 'blinks'} cx="22" cy={21 + 31 * n} r="10" />{/each}
      {/if}
    </svg>
    <figcaption>{#if distant === null}No distant signal in sight{:else}<strong>{expects[distant.aspect]}</strong><br />for {distant.label}{/if}</figcaption>
  </figure>
</div>

<style>
  .lamps { --lamp-red: #ff3b30; --lamp-yellow: #ffc400; --lamp-green: #25d366; --lamp-board: #14171a; --lamp-out: #343a40; display: flex; gap: 20px; }
  figure { display: flex; align-items: center; gap: 10px; margin: 0; min-width: 190px; min-height: 106px; }
  .view { display: grid; width: 44px; height: 104px; place-items: center; }
  .small { gap: 12px; } .small figure { min-width: 168px; min-height: 60px; font-size: 12px; } .small .view { width: 26px; height: 60px; }
  .board { fill: var(--lamp-board); }
  .lamp { fill: var(--lamp-out); }
  .red { fill: var(--lamp-red); } .yellow { fill: var(--lamp-yellow); } .green { fill: var(--lamp-green); }
  .blinks { animation: blinks 1s steps(1) infinite; }
  @keyframes blinks { 50% { fill: var(--lamp-out); } }
  @media (prefers-reduced-motion: reduce) { .blinks { animation: none; } }
</style>
