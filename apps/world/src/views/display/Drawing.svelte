<script lang="ts">
  import { tick, untrack } from 'svelte'
  import type { Observation } from '../../core/observation/model.ts'
  import { FLOW_TEXT, FLOW_TRACE } from '../../features/displays/topology/text.ts'
  import FlowLegend from '../../ui/embed/vignette/FlowLegend.svelte'
  import Sparkline from '../../ui/embed/vignette/Sparkline.svelte'
  import Vessel from '../../ui/embed/vignette/Vessel.svelte'
  import { FLOW_LINE_PX } from '../../ui/embed/vignette/flow-symbols.ts'
  import { VIGNETTE_ROW_PX } from '../../ui/embed/vignette/grid.ts'
  import { paintLines } from '../../ui/embed/vignette/lines.ts'
  import type { AlertTone } from '../../ui/embed/vignette/readout.ts'
  import '../../ui/embed/vignette/openbridge.ts'
  import '@oicl/openbridge-webcomponents/dist/automation/bus/bus.js'
  import '@oicl/openbridge-webcomponents/dist/automation/automation-button/automation-button.js'
  import '@oicl/openbridge-webcomponents/dist/automation/automation-tank/automation-tank.js'
  import '@oicl/openbridge-webcomponents/dist/automation/heat-exchanger/heat-exchanger.js'
  import '@oicl/openbridge-webcomponents/dist/automation/valve-analoge-two-way-icon/valve-analog-two-way-icon.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-pump-on-horizontal.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-pump-off-horizontal.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-pump-static-horizontal.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-pump-on-vertical.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-pump-off-vertical.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-pump-static-vertical.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-electric-generator-ac-on.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-electric-generator-ac-off.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-electric-generator-ac-static.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-twoway-digital-static.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-switch-01-on.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-switch-01-off.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-transformer-01.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-transformer-01-on.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-transformer-01-off.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-sources-01.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-sources-01-on.js'
  import '@oicl/openbridge-webcomponents/dist/icons/icon-sources-01-off.js'
  import { SPARK_WINDOW_MS } from '../../ui/sparkline.ts'
  import { drawingOf } from './drawing-of.ts'
  import type { Ran } from './messages.ts'
  import type { Drawn } from './readings.ts'
  import { type Zoom, firstPart, fitting, larger, opensAt, partIn, scaleOf, smaller, wordsOf, zoomsIn } from './zoom.ts'

  /** The drawing of a display, by today's drawing code from what it is given. */
  const { drawn, readings, ran, display, fills = false, still = false, opensWhole = false, about = '', tall, press: pressed }: {
    readonly drawn: Drawn; readonly readings: readonly Observation[]; readonly ran: Ran
    /** The definition of the display: how large it is drawn is remembered for it. */
    readonly display?: string | undefined
    /** Nobody is there to press anything: it fits its room. */
    readonly still?: boolean
    /** It opens so that all of it is seen: a whole plant in place of the map, and whatever has a page of its own. */
    readonly opensWhole?: boolean
    /** The parts it is a drawing of, as `ToDrawing` says them: where it is larger than its room, the first that is drawn is seen first. */
    readonly about?: string
    /** As large as the room it is in, also larger than it is made. */
    readonly fills?: boolean
    /** Is told how high it is drawn, in pixels, and whether it may have less: it scrolls. */
    readonly tall?: (height: number, scrolls: boolean) => void
    /** Is told which part was pressed; left out, none can be. */
    readonly press?: (element: string) => void
  } = $props()
  let width = $state(0), height = $state(0), bar = $state(0), room = $state<HTMLElement>()
  const drawing = $derived(drawingOf(drawn, readings)), whole = $derived(drawing.height + VIGNETTE_ROW_PX)
  const zooms = zoomsIn(() => localStorage), fits = $derived(fitting({ width: drawing.width, height: whole }, { width, height }, fills))
  /** What a person chose, now or before; until then it opens as its letters can be read, or whole. */
  let chosen = $state<Zoom | undefined>(untrack(() => (still ? undefined : zooms.of(display))))
  const zoom = $derived<Zoom>(still ? 'fit' : chosen ?? (opensWhole ? 'fit' : opensAt(fits)))
  const scale = $derived(scaleOf(zoom, fits)), more = $derived(larger(zoom, fits)), less = $derived(smaller(zoom, fits))
  /** What is in the middle of the room stays there. */
  const make = async (next: Zoom | undefined): Promise<void> => {
    if (next === undefined || room === undefined) return
    const before = scale, at = { x: (room.scrollLeft + room.clientWidth / 2) / before, y: (room.scrollTop + room.clientHeight / 2) / before }
    chosen = next
    moved = true
    zooms.keep(display, next)
    await tick()
    room.scrollTo(at.x * scale - room.clientWidth / 2, at.y * scale - room.clientHeight / 2)
  }
  /** Until a person moved it or pressed a size, a drawing larger than its room is seen at the part it is of, or from where its texts begin, also when
   *  its room gets its height late. So is one whose size was chosen before: its place is not remembered. */
  let moved = false
  const movedIn = (node: HTMLElement) => {
    const KINDS = ['wheel', 'pointerdown', 'keydown'] as const, is = (): void => { moved = true }
    for (const kind of KINDS) node.addEventListener(kind, is, { passive: true })
    return { destroy: (): void => { for (const kind of KINDS) node.removeEventListener(kind, is) } }
  }
  const across = $derived(drawing.width)
  $effect(() => {
    if (zoom === 'fit' || moved || room === undefined || width === 0 || height === 0) return
    // Again when the drawing itself is another one, and not at each reading.
    void across; void whole
    const by = scale, sees = { width: width / by, height: height / by }, names = about.split('\n')
    const { x, y } = untrack(() => firstPart(drawing.texts.map(wordsOf), sees, partIn(drawing.texts, names, sees)))
    room.scrollTo(x * by, y * by)
  })
  const palette = $derived(document.documentElement.dataset.obcTheme === 'dusk' ? 'dusk' as const : 'day' as const)
  const SYMBOL_PX = 2 * VIGNETTE_ROW_PX, FRAME: Readonly<Record<AlertTone, string>> = { caution: 'caution', warning: 'warning', alarm: 'alarm', critical: 'level-critical' }
  /** A trace lies in the tile of a heat exchanger, inside its frame. */
  const TILE = { x: 10, y: 15 }, HOLDS = 60_000
  const seriesOf = (ref: string) => { const points = ran.points[ref]; return points === undefined ? undefined : { holdMs: HOLDS, points: points.map(({ t, v }) => ({ t: t * 1_000, v })) } }
  const traceIn = (title: string) => (range: { readonly min: number; readonly max: number } | null): string => `${title.split(' · ')[0]}, last 10 min: ${range === null ? 'nothing yet' : `${+range.min.toPrecision(4)} to ${+range.max.toPrecision(4)}`}`
  const press = (element: string | undefined): void => { if (element !== undefined) pressed?.(element) }

  $effect(() => tall?.(bar + Math.ceil(whole * scale), zoom !== 'fit'))
  type Paint = Pick<typeof drawing, 'segments' | 'width' | 'height'> & { readonly palette: string; readonly zoom: number }
  const lines = (canvas: HTMLCanvasElement, given: Paint) => { const paint = (now: Paint): void => paintLines(canvas, now, now.segments, now.zoom); paint(given); return { update: paint } }
</script>

<div class="around" style:--row={`${VIGNETTE_ROW_PX}px`}>
{#if !still}<div class="sizes" role="group" aria-label="Size of the drawing" bind:offsetHeight={bar}>
  <button type="button" aria-label="Smaller" disabled={less === undefined} onclick={() => make(less)}>−</button>
  <button type="button" aria-pressed={zoom === 'fit'} onclick={() => make('fit')}>Fit</button>
  <button type="button" aria-label="Larger" disabled={more === undefined} onclick={() => make(more)}>+</button>
  <span aria-live="polite">{Math.round(scale * 100)} %</span>
</div>{/if}
<div class="room" class:scrolls={zoom !== 'fit'} bind:this={room} use:movedIn bind:clientWidth={width} bind:clientHeight={height}><div class="made" style:width={`${Math.ceil(drawing.width * scale)}px`} style:height={`${Math.ceil(whole * scale)}px`}>
  <div class="drawing" style:width={`${drawing.width}px`} style:transform={`scale(${scale})`}>
    <div style:height={`${drawing.height}px`}>
      <canvas use:lines={{ segments: drawing.segments, width: drawing.width, height: drawing.height, palette, zoom: Math.max(1, scale) }}></canvas>
      {#each drawing.buses as bus (bus.id)}
        <obc-bus class="placed" size="small" vertical={bus.vertical} label="" title={bus.title} style:left={`${bus.x}px`} style:top={`${bus.y}px`} style:width={`${bus.width}px`} style:height={`${bus.height}px`}></obc-bus>
      {/each}
      {#each drawing.vessels as item (item.id)}
        <button type="button" disabled={pressed === undefined} class="placed" title={item.title} aria-label={item.title} style:left={`${item.x}px`} style:top={`${item.y}px`} style:width={`${item.width}px`} style:height={`${item.height}px`} onclick={() => press(item.element)}>
          {#if item.kind === 'tank'}
            <obc-automation-tank inert type="generic" orientation="vertical" positioning="button" compact medium="normal" max={100} value={item.level ?? 0} setpoint={item.program ?? undefined} static={item.unknown || item.level === null} showTrendSymbol={false} clickable={false} tag="" alert={item.tone !== null} alertFrameStatus={item.tone === null ? 'caution' : FRAME[item.tone]} alertFrameThickness="small" alertFrameType="regular" showAlertCategoryIcon={false} showAlertIcon={false} style:width="100%" style:height="100%"><span slot="readout"></span></obc-automation-tank>
          {:else if item.kind === 'exchanger'}
            <obc-heat-exchanger inert positioning="button" medium="regular" static={item.unknown} clickable={false} showIcon={item.trace === null} tag="" alert={item.tone !== null} alertFrameStatus={item.tone === null ? 'caution' : FRAME[item.tone]} alertFrameThickness="small" alertFrameType="regular" showAlertCategoryIcon={false} showAlertIcon={false} style:width="100%" style:height="100%"></obc-heat-exchanger>
            {#if item.trace !== null}{@const size = { width: item.width - 2 * TILE.x, height: Math.min(FLOW_TRACE.height + 4, item.height - 2 * TILE.y) }}
              <span class="trace" style:left={`${TILE.x}px`} style:bottom={`${TILE.y}px`}><Sparkline series={seriesOf(item.trace)} now={ran.now * 1_000} windowMs={SPARK_WINDOW_MS} {size} tone={item.tone} text={traceIn(item.title)} doubtful={false} /></span>{/if}
          {:else if item.drawing !== undefined}
            <Vessel id={item.id} width={item.width} height={item.height} origin={{ x: item.x, y: item.y }} drawing={item.drawing} level={item.level} parts={item.parts ?? []} />
          {/if}
        </button>
      {/each}
      {#each drawing.devices as device (device.id)}
        <button type="button" disabled={pressed === undefined} class="placed device" title={device.title} aria-label={device.title} style:left={`${device.x - SYMBOL_PX / 2}px`} style:top={`${device.y - SYMBOL_PX / 2}px`} onclick={() => press(device.element)}>
          <span class="point" inert><obc-automation-button variant="regular" positioning="point" showReadoutStack={false} state={device.on ? 'open' : 'closed'} static={device.unknown} orientation={device.orientation} progress={false} hasBadgeSpacer={false} alert={device.tone !== null} alertFrameStatus={device.tone === null ? 'caution' : FRAME[device.tone]} alertFrameMode="acked-active" alertFrameThickness="small" alertFrameType="regular" showAlertCategoryIcon={false} showAlertIcon={false}>
            {#if device.glyph?.tag === 'obc-valve-analog-two-way-icon'}
              <obc-valve-analog-two-way-icon slot="icon" value={device.glyph.value} closed={device.glyph.value === 0} vertical={device.vertical}></obc-valve-analog-two-way-icon>
            {:else if device.glyph !== null}
              <svelte:element this={device.glyph.tag} slot="icon" usecsscolor style:display={device.mirrored ? 'block' : undefined} style:transform={device.mirrored ? 'scaleX(-1)' : undefined}></svelte:element>
            {/if}
          </obc-automation-button></span>
        </button>
      {/each}
      {#each drawing.texts as text (text.id)}
        <div class={`text ${text.tone ?? ''}`} style:left={`${text.x}px`} style:top={`${text.y}px`} style:width={`${text.width}px`} style:--line={`${FLOW_LINE_PX}px`} title={text.title}>
          {#each text.lines as line, at (at)}{#if line.kind === 'trace' && line.ref !== undefined}<span class="line" style:height={`${FLOW_TRACE.line}px`}><Sparkline series={seriesOf(line.ref)} now={ran.now * 1_000} windowMs={SPARK_WINDOW_MS} size={FLOW_TRACE} tone={text.tone} text={traceIn(text.title)} doubtful={false} /></span>{:else}<span class={line.kind} style:font-size={`${FLOW_TEXT[line.style].size}px`} style:line-height={`${FLOW_TEXT[line.style].line}px`}>{line.text}</span>{/if}{/each}
        </div>
      {/each}
    </div>
    <FlowLegend {drawing} {palette} zoom={1} />
  </div>
</div></div>
</div>

<style>
  .around { display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; } .room { flex: 1; min-height: 0; overflow: hidden; } .room.scrolls { overflow: auto; } .made { overflow: hidden; } .drawing { position: relative; transform-origin: 0 0; } canvas { position: absolute; left: 0; top: 0; }
  button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; border-radius: 4px; z-index: 1; }
  button:disabled { cursor: default; } button:enabled:hover { background: var(--flat-hover-background-color); } button:focus-visible { outline: 2px solid var(--border-focus-color); outline-offset: 2px; }
  .sizes { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 4px; padding: 0 2px 6px; font-size: 13px; color: var(--element-active-color); }
  .sizes button { min-width: 32px; min-height: 32px; padding: 0 8px; border: 1px solid var(--border-outline-color); } .sizes button:disabled { opacity: 0.45; } .sizes button[aria-pressed='true'] { border-width: 2px; font-weight: 700; } .sizes span { min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; }
  @media (pointer: coarse) { .sizes button { min-width: 44px; min-height: 44px; } }
  .placed { position: absolute; } .device { width: calc(2 * var(--row)); height: calc(2 * var(--row)); } .point { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
  .trace { position: absolute; pointer-events: none; }
  .text { position: absolute; display: flex; flex-direction: column; line-height: var(--line); white-space: nowrap; pointer-events: none; z-index: 2; }
  .text span { color: var(--element-active-color); font-variant-numeric: tabular-nums; } .text .name { color: var(--element-neutral-color); }
  .text:is(.caution, .warning, .alarm, .critical) .name { font-weight: 700; color: var(--element-active-color); text-decoration: underline 2px; text-underline-offset: 2px; }
  .text.caution .name { text-decoration-color: var(--display-caution-mark); } .text.warning .name { text-decoration-color: var(--display-warning-mark); }
  .text.alarm .name { text-decoration-color: var(--display-alarm-mark); } .text.critical .name { text-decoration-color: var(--display-critical-mark); }
</style>
