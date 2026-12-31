<script lang="ts">
  import { type Answer, type Data, type Line, type Named, type SessionForm, isIn, timeInWords } from '@leitbild/scenario'
  import { type Held, type Inside, asSentence, saidBy } from '@leitbild/view'
  import { alarmedIn, alarmedInWords, offOf, rowsIn } from '../at-a-glance.ts'
  import type { Reach } from '../panel.ts'
  import { calledBy, calledNow, dataOf, decimalsOf, inWords, lineInWords, opensInWords, recordedInWords, rowCalled, specOf, visualOf } from '../visuals.ts'
  import { standsOf } from '../stands.ts'
  import type { Snippet } from 'svelte'
  import ActionForm from './ActionForm.svelte'
  import type { Offer } from './inside.ts'
  import PanelOf from './PanelOf.svelte'
  import { type Panel, calledIn, definitionOf } from './shown.ts'

  /** One component: what it means, its data as its visual `text` says, its panel, and what of its own may be requested of it. */
  const { held, reach, may, panel, standsAlready, linesAt, releases, changes, views, ride, inside, opens = [] }: {
    readonly held: Held; readonly reach: Reach; readonly may: readonly string[]
    /** Its panel, if it has one that stands now; `standsAlready`: elsewhere on the page. */
    readonly panel: Panel | undefined; readonly standsAlready: boolean
    /** Its own last lines, which of a log no other look tells (forms 9). */
    readonly linesAt: (component: string) => Promise<Answer>
    /** What the session says under which release its lines were written. */
    readonly releases?: SessionForm['releases'] | undefined
    /** The other views that show it, each with its address at this component. */
    readonly views: readonly { readonly name: string; readonly address: string }[]
    /** The picture from inside it, where it is a vehicle, and what has it shown. */
    readonly ride?: Offer | undefined; readonly inside?: ((from: Inside) => void) | undefined
    /** What is opened from here with one press: the overview of a plant, the display of a part. */
    readonly opens?: readonly { readonly words: string; readonly does: () => void }[]
    /** How the scenario is changed here, where a role of this agent may. */
    readonly changes: Snippet
  } = $props()
  type Row = readonly [name: string, of: string]
  const definition = $derived(definitionOf(held, reach.definitions))
  /** How an alarm lies among the others: while nothing has tripped, and where its engine does not say it, that takes no row. */
  const ORDER = ['came first', 'follows from', 'expected after'], hasRow = (of: string): boolean => { const is = dataOf(held, of); return !ORDER.includes(of) || (is !== undefined && is !== null && is !== false) }
  const rows = $derived(rowsIn(definition).filter(([, of]) => hasRow(of)))
  /** What is seen at a glance: that it is off, and what stands in alarm about it, also where the list of alarms folds that. */
  const off = $derived(offOf(held, definition)), alarmed = $derived(alarmedIn(reach.all).get(held.name))
  const all = $derived([...Object.keys(held.variables ?? {}), ...Object.keys(held.parameters ?? {})].map(name => [name, name] as const))
  const requests = $derived(panel?.visual.action)
  /** What may be requested and fits what it does now, each with what its button says. */
  const offered = $derived(may.filter(action => action !== requests).flatMap(action => { const called = calledNow(visualOf(definition, 'text'), held, action, calledBy(action, definition?.actions?.[action])); return called === undefined ? [] : [{ action, called }] }))
  /** The engine that moves it stands. A panel that is drawn here says it itself. */
  const stands = $derived(panel !== undefined && !standsAlready ? [] : standsOf([held.name], reach.all))
  const called = (name: string): string => { const its = reach.all.get(name); return its === undefined ? name : calledIn(its, definitionOf(its, reach.definitions)) }
  let said = $state.raw<Answer>(), lines = $state.raw<Answer>()
  const request = async (action: string, sent?: Named<Data>): Promise<void> => { said = await reach.request(held.name, action, sent) }
  const own = $derived((lines?.done === true ? lines.written ?? [] : []) as readonly Line[])
</script>

{#snippet data(shown: readonly Row[])}
  <dl class="rows">{#each shown as [name, of] (name)}<div><dt title={specOf(definition, of)?.means}>{rowCalled(definition, name, of)}</dt><dd>{inWords(dataOf(held, of), specOf(definition, of)?.unit, decimalsOf(visualOf(definition, 'text'), name))}</dd></div>{/each}</dl>
{/snippet}

<section aria-label={held.name}>
  <h2>{definition === undefined ? held.name : calledIn(held, definition)} <span class="quiet">{held.name}</span></h2>
  {#if definition !== undefined}<p class="quiet">{definition.means}</p>{/if}
  {#each stands as { engine, time, why } (engine)}<p class="wrong">{engine === held.name ? 'It' : called(engine)} stands since {timeInWords(time, reach.date, reach.time)}: {asSentence(why)}{engine === held.name ? '' : ' What is shown of it is of then.'}</p>{/each}
  {#if off !== undefined}<p class="off">{off}</p>{/if}
  {#if alarmed !== undefined}<p class="alarmed" data-alarm={alarmed.priority}>{alarmedInWords(alarmed)}</p>{/if}
  {#if rows.length > 0}{@render data(rows)}{/if}
  {#if views.length > 0 || ride !== undefined || opens.length > 0}<p class="views">{#each opens as { words, does }, at (at)}<button type="button" onclick={does}>{words}</button> {/each}{#if ride !== undefined}<button type="button" onclick={() => inside?.(ride.from)}>{ride.words}</button> {/if}{#each views as { name, address } (name)}<a href={address} target="_blank" rel="noopener" class="opens">{opensInWords(name)}</a> {/each}</p>{/if}
  {#if panel !== undefined && !standsAlready}<PanelOf {panel} {reach} />{/if}
  <div class="actions">{#each offered as { action, called } (action)}<ActionForm {action} {called} spec={definition?.actions?.[action]} {request} />{/each}</div>
  {#if said !== undefined}
    <p role="status" class:wrong={!said.done}>{saidBy(said)}</p>
    {#if said.done && said.tells !== undefined}<dl class="rows">{#each Object.entries(said.tells ?? {}) as [name, told] (name)}<div><dt>{calledBy(name)}</dt><dd>{Array.isArray(told) ? told.map(one => inWords(one as Data)).join(' ') : inWords(told as Data)}</dd></div>{/each}</dl>{/if}
  {/if}
  {#if all.length > rows.length}<details><summary>All its data</summary>{@render data(all)}</details>{/if}
  {@render changes()}
  <details ontoggle={async event => { if (event.currentTarget.open) lines = await linesAt(held.name) }}>
    <summary>Its last lines</summary>
    {#if lines?.done === false}<p class="wrong">{saidBy(lines)}</p>{/if}
    <ol class="lines">{#each [...own].reverse().filter(line => isIn(line.component, held.name) || line.action === undefined) as line (line.n)}<li><span class="quiet">{timeInWords(line.time, reach.date, reach.time)}</span> {lineInWords(line, reach.date, reach.time)} <small class="quiet">{recordedInWords(line, releases)}</small></li>{:else}<li class="quiet">{lines === undefined ? 'Looking …' : 'None.'}</li>{/each}</ol>
  </details>
</section>

<style>
  .views { display: flex; flex-wrap: wrap; gap: 8px; } .opens { padding: 6px 12px; border: 1px solid var(--edge); border-radius: 5px; background: var(--panel); color: var(--text); text-decoration: none; }
  section { display: grid; gap: 8px; } h2 { font-size: 16px; } h2 span { font-size: 12px; font-weight: 400; }
  .off { justify-self: start; padding: 2px 8px; border: 2px solid currentColor; border-radius: 5px; font-weight: 700; } .off::first-letter { text-transform: uppercase; }
  .alarmed { padding-left: 8px; border-left: 4px solid var(--quiet); font-weight: 600; } .alarmed:is([data-alarm='caution'], [data-alarm='warning']) { border-color: #e0a100; } .alarmed:is([data-alarm='alarm'], [data-alarm='emergency']) { border-color: #d92d20; }
  .actions { display: flex; flex-wrap: wrap; gap: 6px; } p { overflow-wrap: anywhere; }
</style>
