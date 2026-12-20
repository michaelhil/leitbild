<script lang="ts">
  import Choice from './Choice.svelte'
  import type { PlanningSubject } from '@leitbild/contracts'
  import type { Edit } from '../plan/edit-schema.ts'
  import { addedAs, equipmentFromWorld, resourceFromWorld, wholeWindowCalendars } from './edit-forms.ts'
  import { factText, routineFact } from './format.ts'
  import MarkTag from './MarkTag.svelte'
  import type { SceneChoice } from './model.ts'
  import type { Context } from './status-text.ts'

  // Link a simulation the person started in World, find items in it by name, and add them as equipment
  // or as crews and tools. Planning only reads World; every value shows its basis and read time.
  // Beside a scene (`besideScene`) an unlinked plan links that scene, and a plan linked to another scene says so.
  let { context, scenes, linkedScene, besideScene = null, busy = false, onLink, onOpenBeside, onRefresh, onOpenWorkspace, onFindScenes, onSearch, onDetail, onPreview }: {
    context: Context
    scenes: readonly SceneChoice[]
    linkedScene: string | null
    besideScene?: string | null
    busy?: boolean
    onLink: (scene: string) => void
    onOpenBeside: (scene: string) => void
    onRefresh: () => void
    onOpenWorkspace: () => void
    onFindScenes: () => void
    onSearch: (text: string) => Promise<readonly PlanningSubject[]>
    onDetail: (locator: string) => Promise<PlanningSubject>
    onPreview: (edits: readonly Edit[], label: string) => void
  } = $props()

  const settings = $derived(context.inputs.settings)
  const scene = $derived(settings.prepared)
  let chosenScene = $state('')
  let text = $state('')
  let results = $state<readonly PlanningSubject[] | null>(null)
  let searching = $state(false)
  let group = $state('')
  let newGroup = $state('')
  let calendar = $state('')
  let kind = $state<'crew' | 'tool'>('tool')
  let problems = $state<readonly string[]>([])

  /** The newest simulation time the read values describe; the wall-clock time of the read is not shown. */
  const latestRead = $derived(context.inputs.world.facts.reduce<string | null>((last, fact) => last === null || Date.parse(fact.at) > Date.parse(last) ? fact.at : last, null))
  const factsOf = (locator: string | undefined) => locator === undefined ? [] : context.inputs.world.facts.filter(fact => fact.locator === locator && routineFact(fact))
  const search = async (event: SubmitEvent) => {
    event.preventDefault()
    if (text.trim() === '') return
    searching = true
    problems = []
    try { results = await onSearch(text.trim()) } catch (error) { problems = [error instanceof Error ? error.message : 'World did not answer.'] } finally { searching = false }
  }
  const add = async (subject: PlanningSubject, as: 'equipment' | 'resource') => {
    problems = []
    try {
      const detail = await onDetail(subject.locator)
      const built = as === 'equipment' ? equipmentFromWorld(detail, { group, newGroup }, context.inputs) : resourceFromWorld(detail, { kind, calendar }, context.inputs)
      if (!built.ok) { problems = built.problems; return }
      onPreview(built.edits, as === 'equipment' ? `Add ${subject.label} as equipment` : `Add ${subject.label} as a ${kind === 'crew' ? 'crew' : 'tool'}`)
    } catch (error) { problems = [error instanceof Error ? error.message : 'World did not answer.'] }
  }
  const wholeWindow = $derived(wholeWindowCalendars(context.inputs)[0]?.key ?? '')
  const matching = $derived(scenes.filter(scene => scene.matches))
  const others = $derived(scenes.filter(scene => !scene.matches))
</script>

<section class="picker" aria-labelledby="picker-title">
  <h2 id="picker-title">Equipment and World</h2>
  {#if settings.scene === null && besideScene !== null}
    {@const beside = besideScene}
    <p>Link this scene to read its values into the plan. Planning only reads World; it never starts, pauses or changes a simulation.</p>
    <button type="button" class="primary" disabled={busy} onclick={() => onLink(beside)}>Link this scene</button>
  {:else if settings.scene === null}
    <p>Planning reads values from a simulation you start in World. It never starts, pauses or changes one.</p>
    {#if matching.length === 0 && scene !== undefined}<p class="hint">No “{scene.title}” simulation is running yet. Start it from its card on the Workspace page, then come back.</p>{/if}
    <div class="actions">
      <button type="button" onclick={onOpenWorkspace}>Open the Workspace</button>
      <button type="button" disabled={busy} onclick={onFindScenes}>Look for running simulations again</button>
    </div>
    {#if scenes.length === 0}<p class="hint">No simulation is running in this Workspace yet.</p>{/if}
    {#if scenes.length > 0}
      <form class="mini-form" onsubmit={(event) => { event.preventDefault(); if (chosenScene !== '') onLink(chosenScene) }}>
        <fieldset>
          <legend>Link the running simulation</legend>
          {#each matching as scene (scene.id)}<label class="inline"><input type="radio" bind:group={chosenScene} value={scene.id} /> {scene.title} <small>{scene.status}</small></label>{/each}
          {#if others.length > 0}
            {#if scene !== undefined}<p class="hint">Other simulations in this Workspace:</p>{/if}
            {#each others as scene (scene.id)}<label class="inline"><input type="radio" bind:group={chosenScene} value={scene.id} /> {scene.title} <small>{scene.status}</small></label>{/each}
          {/if}
        </fieldset>
        <button type="submit" class="primary" disabled={busy || chosenScene === ''}>Link and read its values</button>
      </form>
    {/if}
  {:else}
    {#if besideScene !== null && settings.scene.id !== besideScene}
      {@const other = settings.scene.id}
      <!-- Beside one scene, a plan linked to another says so and opens beside that one; it is not listed under this scene. -->
      <p class="linked-elsewhere">{linkedScene === null ? 'This plan is linked to another simulation, not to this scene.' : `This plan is linked to “${linkedScene}”, not to this scene.`}</p>
      {#if linkedScene !== null}<button type="button" disabled={busy} onclick={() => onOpenBeside(other)}>Open this plan beside “{linkedScene}”</button>{/if}
    {/if}
    <p><MarkTag mark={{ shape: '◉', word: 'Linked' }} tone="world" /> {linkedScene ?? 'A simulation in this Workspace'}.
      {latestRead !== null ? `Values describe simulation time ${context.format.when(latestRead)}.` : context.inputs.world.refreshedAt === null ? 'Its values are not read yet.' : 'Values read; this plan names no World items yet.'}</p>
    <button type="button" disabled={busy} onclick={onRefresh}>Read the World values again</button>
  {/if}

  <h3>Equipment in this plan</h3>
  {#if context.inputs.equipment.length === 0}<p class="hint">None yet.</p>{/if}
  <ul class="item-list">
    {#each context.inputs.equipment as item (item.key)}
      <li id="item-equipment-{item.key}" tabindex="-1">
        <strong>{item.label}</strong>
        {#if item.group}<small>{context.names.group(item.group)}</small>{/if}
        {#if item.supportedBy.length > 0}<small>Unavailable while {context.names.list(item.supportedBy, context.names.equipment)} is out</small>{/if}
        {#if item.locator === undefined}<small><MarkTag mark={{ shape: '●', word: 'Planner' }} /> Not a World item</small>
        {:else if factsOf(item.locator).length === 0}<small><MarkTag mark={{ shape: '?', word: 'Unknown' }} tone="unknown" /> Not read from World yet</small>
        {:else}
          {#each factsOf(item.locator) as fact (fact.id)}<small><MarkTag mark={{ shape: '◉', word: 'World' }} tone="world" /> {factText(fact, context.format)}</small>{/each}
        {/if}
      </li>
    {/each}
  </ul>

  {#if settings.scene !== null}
    <form class="mini-form" onsubmit={search}>
      <h3>Find in World</h3>
      <label>Name<input bind:value={text} placeholder="e.g. pump" /></label>
      <button type="submit" disabled={busy || searching}>{searching ? 'Searching…' : 'Search'}</button>
    </form>
    {#if results !== null}
      {#if results.length === 0}<p class="hint">Nothing in World matches “{text}”.</p>{/if}
      <div class="field-pair">
        <Choice label="Function group for new equipment" bind:value={group} options={[{ value: '', label: 'None' }, ...context.inputs.groups.map(item => ({ value: item.key, label: item.label }))]} />
        <label>Or a new group<input bind:value={newGroup} /></label>
      </div>
      <div class="field-pair">
        <Choice label="New crew or tool is a" bind:value={kind} options={[{ value: 'tool', label: 'tool or vehicle' }, { value: 'crew', label: 'crew' }]} />
        <!-- One "whole window" choice: an existing whole-window calendar stands for it (maint's walk 3, N-B-02). -->
        <Choice label="Available on" bind:value={() => calendar === '' ? wholeWindow : calendar, next => { calendar = next }} options={[...wholeWindow === '' ? [{ value: '', label: 'the whole window' }] : [], ...context.inputs.calendars.map(item => ({ value: item.key, label: item.label }))]} />
      </div>
      <ul class="item-list">
        {#each results as subject (subject.locator)}
          <li>
            <strong>{subject.label}</strong>{#if addedAs(context.inputs, subject.locator)}{' '}<MarkTag mark={{ shape: '✓', word: 'added' }} tone="good" /> <span class="hint">as {addedAs(context.inputs, subject.locator)}</span>{/if} <small>{subject.kind}</small>
            {#each subject.facts.filter(routineFact).slice(0, 4) as fact (fact.id)}<small><MarkTag mark={{ shape: '◉', word: 'World' }} tone="world" /> {factText(fact, context.format)}</small>{/each}
            <span class="actions">
              <button type="button" disabled={busy} onclick={() => add(subject, 'equipment')}>Add as equipment</button>
              <button type="button" disabled={busy} onclick={() => add(subject, 'resource')}>Add as crew or tool</button>
            </span>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#if problems.length > 0}<ul class="problems">{#each problems as problem (problem)}<li>{problem}</li>{/each}</ul>{/if}
</section>
