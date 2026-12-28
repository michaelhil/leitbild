<script lang="ts">
  import '@oicl/openbridge-webcomponents/dist/components/button/button.js'
  import '@oicl/openbridge-webcomponents/dist/components/slide-button/slide-button.js'
  import '@oicl/openbridge-webcomponents/dist/components/slider/slider.js'
  import '@oicl/openbridge-webcomponents/dist/components/toggle-button-group/toggle-button-group.js'
  import '@oicl/openbridge-webcomponents/dist/components/toggle-button-option/toggle-button-option.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-chevron-left-google.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-chevron-right-google.js'
  import { componentPageHref } from '../../../core/external-screens.ts'
  import type { PluginElementActionsProps } from '../../../core/plugins/protocol.ts'
  import { COMPONENT_WINDOW_ROOM, openComponentWindow } from '../../../ui/component-window.ts'
  import ElementNumbers from '../../../ui/embed/vignette/ElementNumbers.svelte'
  import { embeddedDisplayFrame } from '../../../ui/embed/view-host.ts'
  import { querySceneCapability } from '../../../ui/scene-client.ts'
  import { runOnMount } from '../../../ui/svelte-lifecycle.svelte.ts'
  import { fillsWords, lfrBuildingOf, lfrControls, lfrControlWriteId, lfrProjectionSchema, lfrResetAt, lfrStatusId, lfrTripResetId, whoSet, type LfrControl, type LfrProjection, type NumberControl } from '../../../engines/lead-plant/laws/model.ts'
  import CardFacts from './CardFacts.svelte'
  import { listen } from './listen.ts'
  import { send, type Answer } from './send.ts'

  // What a person does with one part of the picture, in its faceplate: what is asked of it now, and its controls. A
  // press selects, a second carries it out; what trips the plant is slid instead, so that a slip does not do it. It
  // reads the unit while it is open. A read that fails, or a display without fresh values, disables all.
  const { sceneId, objectId, elementId, frozen, pinned, short }: PluginElementActionsProps = $props()

  /** The reactor's card: both lead pools stand in its vessel, and three safety functions open it. */
  const leadShownAt = 'CORE'
  /**
   * How often it asks. The page beside it is told of each change, at most every half second (sim/adapter.ts), and counts what
   * there is to look at from that. The reactor's card shows the same count, so it asks as often: asking once a second it
   * could show the number of a moment ago beside the new one, most of all in the first minutes after a trip.
   */
  const asksEveryMs = (element: string): number => element === leadShownAt ? 500 : 1_000
  /** Its 3D model is a building with more in it than this part: the shared card, which names a window by the part alone, has no button for it. */
  const inBuilding = $derived(lfrBuildingOf(elementId))
  const openBuilding = ({ component, building, name }: NonNullable<typeof inBuilding>): void =>
    openComponentWindow({ component, name: `${name}, in the ${building}`, host: embeddedDisplayFrame(), beside: { component: ElementNumbers, props: { sceneId, objectId, elementId, title: 'LFR-01' } } })

  interface Step { readonly key: string; readonly words: string; readonly capabilityId: string; readonly input: Readonly<Record<string, unknown>> }
  const controls = $derived(lfrControls.filter(control => control.at.includes(elementId)))
  const resets = $derived(lfrResetAt.includes(elementId))
  const offers = $derived(controls.length > 0 || resets)

  let unit = $state.raw<LfrProjection | null>(null)
  let failure = $state<string | null>(null)
  let selected = $state.raw<Step | null>(null)
  let sending = $state(false)
  let answer = $state.raw<Answer | null>(null)
  /** Where a person has put each slider, until it is sent. */
  let put = $state<Record<string, number | undefined>>({})
  let unfolded = $state(false)

  let reading = false
  const refresh = async (): Promise<void> => {
    if (reading) return
    reading = true
    try {
      const { plantId: _plant, status: _status, ...projection } = await querySceneCapability<Record<string, unknown>>(sceneId, lfrStatusId, { plantId: objectId })
      unit = lfrProjectionSchema.parse(projection)
      failure = null
    } catch (error) {
      failure = `Controls cannot be read: ${error instanceof Error ? error.message : String(error)}`
    } finally {
      reading = false
    }
  }
  runOnMount(() => {
    void refresh()
    const timer = setInterval(() => { void refresh() }, asksEveryMs(elementId))
    return () => clearInterval(timer)
  })

  /** Of the two that this card switches, those that fill with steam now. */
  const fillingHere = $derived(unit?.filling?.filter(one => controls.some(({ path }) => path === `SG${one}.isolate`)) ?? [])
  const alarmsHere = $derived(unit?.asks.filter(({ at }) => at === elementId) ?? [])
  const disabled = $derived(frozen || failure !== null || sending || unit?.state !== 'running')
  const carryOut = async (step: Step): Promise<void> => {
    if (disabled) return
    sending = true
    answer = await send(sceneId, objectId, step.capabilityId, step.words, step.input)
    sending = false
    selected = null
    put = {}
    await refresh()
  }
  const select = (step: Step): void => { answer = null; selected = step }
  const pressOf = (control: LfrControl): Step => ({ key: control.path, words: control.label, capabilityId: lfrControlWriteId, input: { path: control.path } })
  const switchTo = (control: Extract<LfrControl, { form: 'switch' }>, value: boolean): Step =>
    ({ key: `${control.path} ${value}`, words: `${control.label}: ${value ? control.on : control.off}`, capabilityId: lfrControlWriteId, input: { path: control.path, value } })
  const asked = (control: NumberControl): number => Number(unit!.orders[control.path])
  const shown = (value: number): number => Math.round(value * 10) / 10
  /** A hand on a slider finds whole numbers, and full load. */
  const settled = (control: NumberControl, value: number): number => control.full !== undefined && Math.abs(value - control.full) <= 0.5 ? control.full : Math.round(value)
  const settingOf = (control: NumberControl, value: number): Step =>
    ({ key: `${control.path} number`, words: `${control.label}: ${shown(value)} ${control.unit}`, capabilityId: lfrControlWriteId, input: { path: control.path, value: shown(value) } })
  const automatic = (control: LfrControl): boolean => control.form === 'number' && control.automatic !== undefined && unit!.orders[control.automatic] === true
</script>

{#snippet all(now: LfrProjection)}
  <section class="control" aria-label="Controls">
    {#if frozen}<p class="strong">Plant data stale: controls disabled</p>{/if}
    {#if now.reason !== undefined}<p class="strong">{now.reason}</p>{/if}
    {#each controls as control (control.path)}
      <div class="row">
        {#if control.form === 'press' && control.trips}
          <span class="target">{control.label}</span>
          <obc-slide-button aria-label={control.label} {disabled} onslide={() => { void carryOut(pressOf(control)) }}><span slot="label">Slide to trip</span></obc-slide-button>
        {:else if control.form === 'press'}
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <obc-button variant="normal" fullWidth={true} {disabled} onclick={() => { if (!disabled) select(pressOf(control)) }}>{control.label}</obc-button>
        {:else if control.form === 'switch'}
          {@const on = now.orders[control.path] === true}
          <div class="head"><span class="target">{control.label}</span><span class="now">Now: {on ? control.on : control.off}</span></div>
          <obc-toggle-button-group
            value={selected?.key === `${control.path} ${!on}` ? String(!on) : String(on)} externalControl={true} ariaLabel={control.label}
            onvalue={(event: CustomEvent<{ value: string }>) => { const to = event.detail.value === 'true'; if (to === on) selected = null; else select(switchTo(control, to)) }}
          >
            {#each control.offFirst ? [false, true] : [true, false] as to (to)}
              <obc-toggle-button-option value={String(to)} {disabled}>{to ? control.on : control.off}</obc-toggle-button-option>
            {/each}
          </obc-toggle-button-group>
        {:else if automatic(control)}
          <div class="head"><span class="target">{control.label}</span><span class="now">set by its controller</span></div>
        {:else}
          {@const at = put[control.path] ?? asked(control)}
          {@const who = whoSet(control, now.orders)}
          <div class="head"><span class="target">{control.label}</span><span class="now">{who === undefined ? 'Asked for:' : 'Set to'} {shown(asked(control))} {control.unit}{who === undefined ? '' : ` ${who}`}</span></div>
          {#if control.note !== undefined}<span class="now">{control.note}</span>{/if}
          <span class="setting" aria-live="polite">Set {shown(put[control.path] === undefined ? at : settled(control, at))} {control.unit}</span>
          <obc-slider
            class="slider" min={control.min} max={control.max} step={control.step} stepClick={1} value={at} {disabled} hasLeftIcon={true} hasRightIcon={true}
            decrementLabel={`${control.label}: less`} incrementLabel={`${control.label}: more`} aria-label={control.label}
            use:listen={{
              value: event => { put[control.path] = (event as CustomEvent<number>).detail },
              change: event => { const value = settled(control, (event as CustomEvent<number>).detail); put[control.path] = value; select(settingOf(control, value)) },
            }}
          ><obi-chevron-left-google slot="icon-left"></obi-chevron-left-google><obi-chevron-right-google slot="icon-right"></obi-chevron-right-google></obc-slider>
        {/if}
      </div>
    {/each}
    {#if resets && now.reset !== undefined}
      <div class="row">
        <span class="target">Reset the trip</span>
        {#if now.reset.refused === undefined}
          <obc-slide-button aria-label="Reset the trip" {disabled} onslide={() => { void carryOut({ key: 'reset', words: 'Trip reset', capabilityId: lfrTripResetId, input: {} }) }}><span slot="label">Slide to reset</span></obc-slide-button>
          {#if now.tripped}<span class="now">The shutdown rods stay in until they are drawn out.</span>{/if}
        {:else}
          <span class="now">No reset: {now.reset.refused}.</span>
        {/if}
      </div>
    {/if}
    {#if selected !== null}
      {@const step = selected}
      <!-- One place for what carries a choice out, under every control: choosing then moves none of them, and it never
           comes to lie where a choice was pressed. -->
      <!-- What is confirmed stands above the button: inside it, words too long for one line are cut off. -->
      <div class="confirm">
        <span class="target">{step.words}</span>
        <!-- An obc-button is a button: the native button inside it takes Enter and Space. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <obc-button variant="raised" fullWidth={true} aria-label={`Confirm: ${step.words}`} {disabled} onclick={() => { void carryOut(step) }}>Confirm</obc-button>
      </div>
    {/if}
    {#if answer !== null}<p class:strong={answer.refused} role="status">{answer.text}</p>{/if}
  </section>
{/snippet}

<!-- The controls come first: a sentence that comes or grows while a person presses then moves none of them. -->
{#if offers && unit !== null}
  {#if pinned || short}
    <details bind:open={unfolded}>
      <summary>Controls</summary>
      {@render all(unit)}
    </details>
  {:else}
    {@render all(unit)}
  {/if}
{/if}
{#if fillingHere.length > 0}<p class="strong" role="status">{fillsWords(fillingHere)}</p>{/if}
{#snippet said()}
  {#each alarmsHere as { title, text } (title)}<p><span class="strong">{title}.</span> {text}</p>{/each}
{/snippet}
{#if alarmsHere.length > 0 && unit?.procedure !== undefined && !unit.tripped}
  <!-- A procedure says what to do, and it goes by the readings: the card keeps its room for them. -->
  <details>
    <summary>{alarmsHere.length === 1 ? 'About this alarm' : 'About these alarms'}</summary>
    {@render said()}
  </details>
{:else}
  {@render said()}
{/if}
{#if elementId === leadShownAt && unit?.lead !== undefined}
  <!-- Never folded away. At power the three readings that each of the two switches above needs, which the card's rows may have no room for; after a trip how far the lead is from freezing, and how the unit stands. -->
  <p class="strong">{unit.outlets ?? unit.lead}</p>
  {#if unit.inlets !== undefined}<p class="strong">{unit.inlets}</p>{/if}
  {#if unit.facts !== undefined}<CardFacts projection={unit} facts={unit.facts} />{/if}
{/if}
{#if inBuilding !== undefined}
  {@const at = inBuilding}
  <p class="building">
    {#if innerWidth >= COMPONENT_WINDOW_ROOM.width && innerHeight >= COMPONENT_WINDOW_ROOM.height}<button type="button" onclick={() => openBuilding(at)}>Open in 3D</button>{/if}<a href={componentPageHref(at.component)} target="_blank" rel="noopener">About the {at.building} ↗</a>
  </p>
{/if}
{#if failure !== null}<p class="strong" role="status">{failure}</p>{/if}

<style>
  .control { display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
  .row { display: flex; flex-direction: column; gap: 4px; padding: 4px 0; border-bottom: 1px solid var(--border-divider-color); }
  .row:last-of-type { border-bottom: 0; }
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .target { font-weight: 600; color: var(--element-active-color); }
  .now { color: var(--element-neutral-color); }
  .setting { align-self: center; font-weight: 700; font-variant-numeric: tabular-nums; color: var(--element-active-color); }
  .slider { width: 100%; min-width: 220px; }
  /* In a card taller than its room it stays in sight. */
  .confirm { position: sticky; bottom: 0; display: flex; flex-direction: column; gap: 4px; padding-top: 4px; background: var(--container-global-color); }
  p { margin: 0; font-size: 12px; color: var(--element-neutral-color); overflow-wrap: anywhere; }
  /* As the shared card has them for a part with a model of its own. */
  .building button { min-height: 40px; padding: 0 12px 0 4px; border: none; background: none; font: inherit; font-weight: 600; color: var(--element-active-color); cursor: pointer; }
  .building button:hover { text-decoration: underline; }
  .building a { display: inline-flex; align-items: center; min-height: 40px; padding: 0 4px; color: var(--element-active-color); }
  .building a:focus-visible, .building button:focus-visible { outline: 2px solid var(--border-focus-color); }
  .strong { font-weight: 600; color: var(--element-active-color); }
  summary { min-height: 24px; line-height: 24px; cursor: pointer; font-size: 12px; font-weight: 600; color: var(--element-active-color); }
</style>
