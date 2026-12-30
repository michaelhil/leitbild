<script lang="ts">
  import { type Answer, timeInWords } from '@leitbild/scenario'
  import { asSentence, saidBy } from '@leitbild/view'
  import { intoView } from '../into-view.ts'
  import type { Reach } from '../panel.ts'
  import { standsOf } from '../stands.ts'
  import { followed } from '../visuals.ts'
  import { panelOf } from './found.ts'
  import { type Panel, calledIn, definitionOf, restsOn } from './shown.ts'

  /** The panel of one component, by the code its visual names, and what was refused there last. Without the code: what it means (110). */
  const { panel, reach, named = false, enlarge, hasRoomOf }: {
    readonly panel: Panel; readonly reach: Reach; readonly named?: boolean
    /** Gives it more room than the column, where its visual lets a person choose that. */
    readonly enlarge?: (() => void) | undefined
    readonly hasRoomOf?: 'map' | 'page' | undefined
  } = $props()
  const held = $derived(panel.held), definition = $derived(panel.definition), visual = $derived(panel.visual)
  const loads = $derived(panelOf(visual)?.())
  const stands = $derived(standsOf(restsOn(panel, reach.all, reach.definitions), reach.all))
  const called = (name: string): string => { const its = reach.all.get(name); return its === undefined ? name : calledIn(its, definitionOf(its, reach.definitions)) }
  let said = $state.raw<Answer>()
  const request: Reach['request'] = async (component, action, sent) => said = await reach.request(component, action, sent)
  const hold: Reach['hold'] = (component, action, sent, told) => reach.hold(component, action, sent, answer => { said = answer; told?.(answer) })
</script>

<section aria-label="Panel of {held.name}">
  {#if named}<h2 title={held.name}>{calledIn(held, definition)}</h2>{/if}
  {#if enlarge !== undefined}<div><button type="button" onclick={enlarge}>Make it large</button></div>{/if}
  {#each stands as { engine, time, why } (engine)}<p class="wrong" role="status">{called(engine)} stands since {timeInWords(time, reach.date, reach.time)}: {asSentence(why)} What is shown of it is of then.</p>{/each}
  {#if loads === undefined}<p>{definition.means}</p><p class="quiet">This page has no panel “{visual.code}”.</p>
  {:else}
    {#await loads then Panel}<Panel all={reach.all} definitions={reach.definitions} lines={reach.lines} time={reach.time} date={reach.date} broken={reach.broken} may={reach.may} choose={reach.choose} isOpened={reach.isOpened} opens={reach.opens} {...(reach.toMap === undefined ? {} : { toMap: reach.toMap })} {...(reach.looksAt === undefined ? {} : { looksAt: reach.looksAt })} {...(reach.tries === undefined ? {} : { tries: reach.tries })} ask={reach.request} {request} {hold} {hasRoomOf} {held} {definition} {visual} follows={followed(visual, held)} />
    {:catch}<p class="wrong">The panel “{visual.code}” was not loaded. Load the page again.</p>{/await}
  {/if}
  {#if said?.done === false}{#key said}<p class="wrong" role="alert" use:intoView>{saidBy(said)}</p>{/key}{/if}
</section>

<style>section { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; } /* A panel that has nothing to show takes no room. */ section:not(:has(*)) { display: none; } h2 { font-size: 16px; } p { overflow-wrap: anywhere; }</style>
