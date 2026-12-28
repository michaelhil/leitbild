<script lang="ts">
  import { X } from 'lucide-svelte'
  import type { OperationalObject } from '../../../core/model/index.ts'
  import type { SurfacePanelProps } from '../../../ui/surface-panel-interaction.ts'
  import { lfrControls, lfrControlWriteId, lfrProjectionOf, lfrStatusLabel, lfrTripResetId, whoSet, type LfrControl, type NumberControl } from '../../../engines/lead-plant/laws/model.ts'
  import { send, type Answer } from './send.ts'
  import UnitNow from './UnitNow.svelte'

  // What a person does on each LFR-01 unit of the scene, beside what the unit reads. The displays show the plant itself,
  // and the faceplates of its parts offer the same controls (ElementActions.svelte). All that comes and goes stands in
  // boxes of a fixed height, so that no button moves under a finger.
  const { sceneId, objects, onClose }: SurfacePanelProps = $props()
  const units = $derived(objects.flatMap(object => { const projection = lfrProjectionOf(object); return projection === null ? [] : [{ object, projection }] }))
  const trips = lfrControls.filter(control => control.form === 'press' && control.trips)
  const pumps = lfrControls.filter(control => /^LP\d\.run$/u.test(control.path)), generators = lfrControls.filter(control => control.path.endsWith('.isolate'))
  const others = lfrControls.filter(control => ![...trips, ...pumps, ...generators].includes(control))

  let answers = $state.raw<ReadonlyArray<Answer & { readonly unit: string }>>([])
  /** Presses not yet answered. They go out one after the other, so that none is lost and their order holds. */
  let waiting = 0
  let sent: Promise<unknown> = Promise.resolve()
  /** The trip pressed once: it takes a second press, so that a slip does not do it. */
  let sure = $state<string | null>(null)
  /** Numbers typed and not yet sent, by unit and path. */
  let typed = $state<Record<string, number | undefined>>({})

  const press = async (unit: OperationalObject, capabilityId: string, done: string, input: Readonly<Record<string, unknown>> = {}): Promise<boolean> => {
    if (waiting === 0) answers = []
    waiting += 1
    const mine = sent.then(() => send(sceneId, unit.id, capabilityId, done, input))
    sent = mine
    const answer = await mine
    waiting -= 1
    // What was refused is read first.
    answers = [...answers, { ...answer, unit: unit.id }].sort((one, other) => Number(other.refused) - Number(one.refused))
    return !answer.refused
  }
  const set = async (unit: OperationalObject, control: NumberControl, value: number): Promise<void> => {
    if (await press(unit, lfrControlWriteId, `${control.label} ${value} ${control.unit}`, { path: control.path, value })) typed[`${unit.id} ${control.path}`] = undefined
  }
  const oneDecimal = (value: unknown): number => Math.round(Number(value) * 10) / 10
</script>

<section class="lfr-controls" aria-label="LFR-01 controls">
  <header>
    <h2>LFR-01 controls</h2>
    <button class="close" type="button" aria-label="Close LFR-01 controls" onclick={onClose}><X size={16} /></button>
  </header>
  {#each units as { object, projection } (object.id)}
    {@const disabled = projection.state !== 'running'}
    <article>
      <h3>{object.label} <span class="state" class:bad={projection.tripped || projection.state === 'stopped'} class:warn={projection.activeAlarms > 0}>{lfrStatusLabel(projection)}</span></h3>
      <div class="buttons two">
        {#each trips as control (control.path)}
          {@const key = `${object.id} ${control.path}`}
          <button type="button" class="trip" {disabled} onclick={() => { if (sure === key) { sure = null; void press(object, lfrControlWriteId, control.label, { path: control.path }) } else sure = key }} onblur={() => { if (sure === key) sure = null }}>{sure === key ? `Press again: ${control.label.toLowerCase()}` : control.label}</button>
        {/each}
      </div>
      <div class="buttons reset"><button type="button" disabled={disabled || projection.reset === undefined || projection.reset.refused !== undefined} onclick={() => { void press(object, lfrTripResetId, 'Trip reset') }}>Reset the trip</button></div>
      <div class="answers" role="status">
        {#each answers.filter(({ unit }) => unit === object.id) as answer}<p class:bad={answer.refused}>{answer.text}</p>{/each}
      </div>
      <h4>The unit now</h4>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="now" role="region" aria-label="The unit now" tabindex="0">
        <UnitNow {projection} />
      </div>
      <h4>Lead pumps</h4>
      {@render switches(object, projection.orders, pumps, disabled)}
      <details>
        <summary>All controls</summary>
        {#each others as control (control.path)}
          {#if control.form === 'switch'}
            {@const on = projection.orders[control.path] === true}
            <div class="row">
              <span>{control.label}</span>
              <button type="button" aria-pressed={on} aria-label={`${control.label}: ${on ? control.on : control.off}. Change to ${on ? control.off : control.on}`} {disabled}
                onclick={() => { void press(object, lfrControlWriteId, `${control.label}: ${on ? control.off : control.on}`, { path: control.path, value: !on }) }}>{on ? control.on : control.off}</button>
            </div>
          {:else if control.form === 'number'}
            {@const key = `${object.id} ${control.path}`}
            {@const held = control.automatic !== undefined && projection.orders[control.automatic] === true}
            {#if !held}
              <!-- The unit says why it refuses a number; the browser would stop it first, without a reason. -->
              <form class="row" novalidate onsubmit={event => { event.preventDefault(); void set(object, control, typed[key] ?? oneDecimal(projection.orders[control.path])) }}>
                <label for={key}>{control.label}</label>
                <input id={key} type="number" min={control.min} max={control.max} step="0.1" required value={typed[key] ?? oneDecimal(projection.orders[control.path])} {disabled}
                  oninput={event => { const value = event.currentTarget.valueAsNumber; typed[key] = Number.isNaN(value) ? undefined : value }} />
                <span class="unit">{control.unit}</span>
                <button type="submit" disabled={disabled || typed[key] === undefined}>Set</button>
              </form>
              {#if control.note !== undefined}<p class="reason">{control.note}</p>{/if}
              {#if whoSet(control, projection.orders) !== undefined}<p class="reason">Set to {oneDecimal(projection.orders[control.path])} {control.unit} {whoSet(control, projection.orders)}</p>{/if}
            {/if}
          {:else}
            <div class="buttons"><button type="button" {disabled} onclick={() => { void press(object, lfrControlWriteId, control.label, { path: control.path }) }}>{control.label}</button></div>
          {/if}
        {/each}
        <h4>Steam generators</h4>
        {@render switches(object, projection.orders, generators, disabled)}
      </details>
      <dl>
        {#each projection.fields as field (field.key)}
          <div><dt>{field.label}</dt><dd>{field.value}</dd></div>
        {/each}
      </dl>
    </article>
  {:else}
    <p>No LFR-01 unit in this scene.</p>
  {/each}
</section>

<!-- One button for each of eight alike parts: its number, how it stands, and a press changes that. -->
{#snippet switches(object: OperationalObject, orders: Readonly<Record<string, boolean | number>>, controls: ReadonlyArray<LfrControl>, disabled: boolean)}
  <div class="buttons four">
    {#each controls as control, index (control.path)}
      {#if control.form === 'switch'}
        {@const on = orders[control.path] === true}
        <button type="button" aria-pressed={on} aria-label={`${control.label}: ${on ? control.on : control.off}. Change to ${on ? control.off : control.on}`} {disabled}
          onclick={() => { void press(object, lfrControlWriteId, `${control.label}: ${on ? control.off : control.on}`, { path: control.path, value: !on }) }}
        >{index + 1} <small>{on ? control.on : control.off}</small></button>
      {/if}
    {/each}
  </div>
{/snippet}

<style>
  .lfr-controls {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 12;
    box-sizing: border-box;
    width: min(320px, calc(100% - 24px));
    max-height: calc(100% - 72px);
    overflow: auto;
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel);
    color: var(--text);
    font-size: 13px;
  }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; font-size: 12px; font-weight: 750; color: var(--muted); }
  h3 { display: flex; justify-content: space-between; margin: 8px 0; font-size: 14px; }
  h4 { margin: 8px 0 4px; font-size: 12px; font-weight: 600; color: var(--muted); }
  .state { color: var(--success); }
  .warn { color: var(--warning); }
  .buttons { display: grid; gap: 6px; }
  .two { grid-template-columns: repeat(2, 1fr); }
  .four { grid-template-columns: repeat(4, 1fr); }
  small { display: block; font-size: 11px; color: var(--muted); }
  button { min-height: 44px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel-strong); color: inherit; font: inherit; cursor: pointer; }
  button:focus-visible, input:focus-visible, summary:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  button:disabled { opacity: .5; cursor: default; }
  .reset { margin-top: 6px; }
  details { margin-top: 6px; border-top: 1px solid var(--border); }
  summary { min-height: 32px; line-height: 32px; font-weight: 600; cursor: pointer; }
  .row { display: flex; align-items: center; gap: 6px; margin: 4px 0; }
  .row > :first-child { flex: 1; }
  .row button { min-width: 48px; min-height: 36px; }
  input { box-sizing: border-box; width: 64px; min-height: 36px; border: 1px solid var(--border); border-radius: 8px; background: var(--panel-strong); color: inherit; font: inherit; text-align: right; }
  .unit { width: 24px; color: var(--muted); }
  .close { min-width: 44px; border: 0; background: transparent; }
  .trip { border-color: var(--critical); color: var(--critical); font-weight: 700; }
  .trip, .reset button { height: 48px; }
  /* Four lines: a refusal says why, and what to do instead. */
  .answers { box-sizing: border-box; height: 72px; margin: 6px 0; overflow: auto; color: var(--muted); }
  .answers p { margin: 0; overflow-wrap: anywhere; }
  .now { box-sizing: border-box; height: 232px; overflow: auto; padding: 8px; border: 1px solid var(--border); border-radius: 8px; }
  .now:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
  .reason { margin: 0 0 8px; overflow-wrap: anywhere; }
  .bad { color: var(--critical); }
  dl { margin: 12px 0 0; }
  dl div { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; border-top: 1px solid var(--border); }
  dt { color: var(--muted); }
  dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
</style>
