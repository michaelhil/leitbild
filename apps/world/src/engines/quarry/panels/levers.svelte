<script lang="ts">
  import { onDestroy } from 'svelte'
  import type { Data, Named } from '@leitbild/scenario'
  import { inWords } from '../../../views/visuals.ts'

  /**
   * The driver of a machine: what the machine does and carries, where it points, its levers, what can be done with stone, and what the last digging or emptying came to. A lever goes while a button or
   * its key is held. As long as any is held, one request stays open; its last data are the levers at rest, so that a machine
   * nobody holds stands. `held` is the role, and the machine is what contains it.
   */
  const { held, all, may, request, hold }: {
    readonly held: { readonly name: string }
    readonly all: ReadonlyMap<string, { readonly of?: string; readonly parameters?: Named<Data>; readonly variables?: Named<Data> }>
    readonly may: (component: string, action: string) => boolean
    readonly request: (component: string, action: string) => Promise<unknown>
    readonly hold: (component: string, action: string, sent: Named<Data>) => { change(sent: Named<Data>): void; close(): void }
  } = $props()
  const BUTTONS = [
    { name: 'Left', keys: ['KeyA', 'ArrowLeft'], lever: 'turn', to: 1 }, { name: 'Forward', keys: ['KeyW', 'ArrowUp'], lever: 'go', to: 1 }, { name: 'Right', keys: ['KeyD', 'ArrowRight'], lever: 'turn', to: -1 },
    { name: 'Horn', keys: ['KeyH'], lever: 'horn', to: 1 }, { name: 'Back', keys: ['KeyS', 'ArrowDown'], lever: 'go', to: -1 }, { name: 'Brake', keys: ['Space'], lever: 'brake', to: 1 },
  ] as const
  const machine = $derived(held.name.slice(0, held.name.lastIndexOf('/'))), work = $derived(`${machine}/stone-work`), now = $derived(all.get(machine)?.variables ?? {}), does = $derived(all.get(work)?.variables?.does), came = $derived(all.get(work)?.variables?.['came to'])
  /** Only a loader digs. */
  const actions = $derived((all.get(machine)?.of?.startsWith('quarry/tipper-truck') ? ['empty'] : ['dig', 'empty']).filter(action => may(work, action)))
  /** Where it points, from north and clockwise, as a compass has it; `turn` goes the other way round. */
  const heading = $derived.by(() => { const turn = (now.at as { readonly turn?: number } | null | undefined)?.turn; return turn === undefined ? undefined : Math.round(360 - turn) % 360 })

  let pressed = $state.raw<readonly string[]>([]), open: ReturnType<typeof hold> | undefined
  const levers = (): Named<number> => {
    const at: Record<string, number> = { go: 0, turn: 0, brake: 0, horn: 0 }
    for (const { name, lever, to } of BUTTONS) if (pressed.includes(name)) at[lever]! += to
    return at
  }
  const press = (name: string, down: boolean): void => {
    if (pressed.includes(name) === down) return
    pressed = down ? [...pressed, name] : pressed.filter(one => one !== name)
    if (open === undefined) open = hold(machine, 'move the levers', levers()); else open.change(levers())
    if (pressed.length === 0) open.close(), open = undefined
  }
  const letGo = (): void => { for (const name of pressed) press(name, false) }
  const key = (event: KeyboardEvent, on: string, down: boolean): void => {
    const button = BUTTONS.find(({ name, keys }) => (event.code === 'Enter' ? name === on : (keys as readonly string[]).includes(event.code)))
    if (button === undefined || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    if (!event.repeat) press(button.name, down)
  }
  onDestroy(letGo)
</script>

<svelte:window onblur={letGo} />
<strong>{inWords(all.get(machine)?.parameters?.label)}</strong>
<dl>
  <div><dt>Does</dt><dd>{inWords(does)}</dd></div>
  <div><dt>Speed</dt><dd>{inWords(typeof now.speed === 'number' ? Math.round(now.speed) : undefined, 'km/h')}</dd></div>
  <div><dt>Load</dt><dd>{inWords(typeof now.load === 'number' ? Math.round(now.load * 10) / 10 : undefined, 't')}</dd></div>
  <div><dt>Points</dt><dd>{inWords(heading, 'deg')}{#if heading !== undefined} <span class="way" aria-hidden="true" style:transform={`rotate(${heading}deg)`}>↑</span>{/if}</dd></div>
</dl>
<div class="levers" role="group" aria-label="Levers: W A S D or the arrows, Space brakes" onfocusout={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) letGo() }}>
  {#each BUTTONS as { name } (name)}
    <button type="button" aria-pressed={pressed.includes(name)} onkeydown={event => key(event, name, true)} onkeyup={event => key(event, name, false)} onpointerdown={event => { event.currentTarget.setPointerCapture(event.pointerId); press(name, true) }} onpointerup={() => press(name, false)} onpointercancel={() => press(name, false)}>{name}</button>
  {/each}
</div>
<p class="quiet">Hold a button, or press one and use W A S D or the arrows; Space brakes.</p>
<div class="stone">
  {#each actions as action (action)}<button type="button" onclick={() => { void request(work, action) }}>{action === 'dig' ? 'Dig' : 'Empty'}</button>{/each}
</div>
{#if typeof came === 'string'}<p aria-live="polite">{came}</p>{/if}

<style>
  dl { display: flex; gap: 16px; margin: 0; } dt { font-size: 12px; } dd { margin: 0; font-variant-numeric: tabular-nums; }
  .levers { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .levers button { min-height: 44px; touch-action: none; user-select: none; }
  button[aria-pressed='true'] { outline: 2px solid currentColor; outline-offset: -2px; } .way { display: inline-block; } .stone { display: flex; gap: 6px; } p { margin: 0; }
</style>
