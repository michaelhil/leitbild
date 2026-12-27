<script lang="ts">
  import type { Definition, Named, Data, Visual } from '@leitbild/scenario'

  /**
   * A helm: a course and a speed, ordered step by step or typed. The visual that names it says with `action` which action orders
   * them, and with `shows` which variables say what is ordered now. The two are sent as `course` and `speed`.
   */
  const { visual, follows, definition, request }: {
    readonly visual: Visual; readonly follows: Named<Data>; readonly definition: Definition; readonly request: (action: string, sent?: Named<Data>) => Promise<unknown>
  } = $props()
  const action = $derived(String(visual.action)), says = $derived(definition.actions?.[action]?.with ?? {})
  const parts = [{ name: 'course', step: 5, less: '5 degrees to port', more: '5 degrees to starboard' }, { name: 'speed', step: 1, less: 'one slower', more: 'one faster' }] as const
  const now = (name: string): number | undefined => (typeof follows[name] === 'number' ? Math.round(follows[name] * 10) / 10 : undefined)
  /** The next whole step from what is ordered; a course goes round, and nothing passes the limits the definition says. */
  const stepped = (name: string, step: number, way: 1 | -1): number => {
    const from = now(name) ?? 0, to = way > 0 ? (Math.floor(from / step + 1e-6) + 1) * step : (Math.ceil(from / step - 1e-6) - 1) * step, [least, most] = says[name]?.limits ?? [-Infinity, Infinity]
    return name === 'course' ? (to + 360) % 360 : Math.max(least, Math.min(most, to))
  }
  const order = (name: string, to: number): void => { if (Number.isFinite(to)) void request(action, { [name]: to }) }
</script>

{#each parts as { name, step, less, more } (name)}
  <div role="group" aria-label={name}>
    <span>{name}</span>
    <button type="button" aria-label={less} onclick={() => order(name, stepped(name, step, -1))}>−{step}</button>
    <input type="number" step="any" aria-label="{name} ordered" min={says[name]?.limits?.[0]} max={says[name]?.limits?.[1]} value={now(name)} onchange={event => order(name, event.currentTarget.valueAsNumber)} />
    <button type="button" aria-label={more} onclick={() => order(name, stepped(name, step, 1))}>+{step}</button>
    <span class="quiet">{says[name]?.unit ?? ''}</span>
  </div>
{/each}

<style>
  div { display: grid; grid-template-columns: 4em auto 6em auto 2em; align-items: center; gap: 6px; }
  input { width: 100%; text-align: right; font-variant-numeric: tabular-nums; }
</style>
