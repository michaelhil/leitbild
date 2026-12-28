<script lang="ts">
  import type { PanelGiven } from '../../views/panel.ts'
  import type { OptionSeen } from './seen.ts'
  import { inHours } from './chart.ts'

  /** The options beside each other: what each comes to, why it cannot be done, and which was agreed. */
  const { options, goals, given, busy, ask, title }: {
    readonly options: readonly OptionSeen[]; readonly goals: readonly string[]; readonly given: PanelGiven; readonly busy: boolean; readonly title: string
    readonly ask: (component: string, action: string, sent: Parameters<PanelGiven['request']>[2], about: string) => Promise<void>
  } = $props()
  const best = $derived(options.find(one => one.recommended)), shown = $derived(options.find(one => one.shown))
  let choosing = $state<string>(), as = $state(''), note = $state(''), other = $state.raw<{ readonly name: string; readonly says: string }>()
  const compare = async (one: OptionSeen, to: OptionSeen): Promise<void> => {
    const answer = await given.request(one.name, 'compare', { to: to.name })
    if (!answer.done) { other = undefined; return }
    const { 'hours later': later, 'costs more by': more, tasks } = answer.tells as { readonly 'hours later'?: number; readonly 'costs more by'?: number; readonly tasks?: readonly unknown[] }, currency = String(given.held.parameters?.currency)
    const says = [later === undefined ? '' : later === 0 ? 'finished at the same hour' : `finished ${inHours(Math.abs(later))} ${later > 0 ? 'later' : 'earlier'}`, more === undefined ? '' : more === 0 ? 'costs the same' : `costs ${Math.abs(more).toLocaleString('en-GB')} ${currency} ${more > 0 ? 'more' : 'less'}`, `${tasks?.length ?? 0} tasks lie otherwise`]
    other = { name: one.name, says: `Against “${to.label}”: ${says.filter(part => part !== '').join(', ')}.` }
  }
  const choose = async (event: SubmitEvent, one: OptionSeen): Promise<void> => {
    event.preventDefault()
    if ((await given.request(one.name, 'hold', { as, ...(note === '' ? {} : { note }) })).done) choosing = undefined
  }
</script>

<section aria-label="Options of {title}">
  <h3>Options</h3>
  {#if goals.length > 0}<p class="quiet">{best === undefined ? 'None is recommended.' : `“${best.label}” is recommended.`} What counts, the first before the next: {goals.join(', ')}.</p>{/if}
  <ol>
    {#each options as one (one.name)}
      <li class:shown={one.shown}>
        <div class="head"><b>{one.label}</b>{#if one.recommended}<span class="tag good">recommended</span>{/if}{#if one.heldAs !== undefined}<span class="tag good" title={one.heldNote}>chosen: {one.heldAs}</span>{/if}{#if one.is !== 'fits'}<span class="tag bad">{one.is}</span>{/if}{#if one.old}<span class="tag bad">the schedule was changed since</span>{/if}</div>
        {#if one.is === 'fits'}<dl class="rows"><div><dt>Finished</dt><dd>{one.finishes}</dd></div><div><dt>Costs beside</dt><dd>{one.cost}</dd></div><div><dt>Buys</dt><dd>{one.buys}</dd></div></dl>{/if}
        {#each one.late as said, i (i)}<p class="wrong">{said}</p>{/each}
        <p>{one.says}</p>
        {#if one.best !== undefined}<p class="quiet">{one.best}</p>{/if}
        {#each one.notes as said, i (i)}<p class="quiet">{said}</p>{/each}
        <div class="line">
          {#if one.is === 'fits' && given.may(one.name, 'show')}<button type="button" disabled={busy || one.shown} onclick={() => ask(one.name, 'show', undefined, '')}>{one.shown ? 'Shown' : 'Show'}</button>{/if}
          {#if one.is === 'fits' && one.heldAs === undefined && given.may(one.name, 'hold')}<button type="button" disabled={busy} onclick={() => { choosing = one.name; as = one.label; note = '' }}>Choose …</button>{/if}
          {#if one.heldAs !== undefined && given.may(one.name, 'let go')}<button type="button" disabled={busy} onclick={() => ask(one.name, 'let go', undefined, '')}>Let go</button>{/if}
          {#if (one.is === 'fits' || one.is === 'cannot be done') && given.may(one.name, 'explain')}
            <button type="button" disabled={busy} onclick={() => ask(one.name, 'explain', { ask: one.is === 'fits' ? 'what sets the finish' : 'why it cannot be done' }, one.is === 'fits' ? `What sets the finish of “${one.label}”` : `Why “${one.label}” cannot be done`)}>{one.is === 'fits' ? 'What sets the finish?' : 'Why not?'}</button>
          {/if}
          {#if one.is === 'fits' && shown !== undefined && !one.shown && given.may(one.name, 'compare')}<button type="button" disabled={busy} onclick={() => compare(one, shown)}>Compare with the one shown</button>{/if}
        </div>
        {#if other?.name === one.name}<p role="status">{other.says}</p>{/if}
        {#if choosing === one.name}
          <form class="line" onsubmit={event => choose(event, one)}><label>Agreed as<input bind:value={as} required /></label><label>Note<input bind:value={note} /></label><button>Choose it</button><button type="button" onclick={() => { choosing = undefined }}>Not now</button></form>
        {/if}
      </li>
    {/each}
  </ol>
</section>

<style>
  section { display: grid; gap: 8px; min-width: 0; } h3 { font-size: 14px; } p { overflow-wrap: anywhere; }
  ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 10px; list-style: none; } li { display: grid; gap: 6px; align-content: start; min-width: 0; padding: 10px; border: 1px solid var(--edge); border-radius: 6px; } .shown { border-color: var(--accent); }
  .head, .line { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } button { min-height: 32px; } .tag { padding: 1px 7px; border: 1px solid; border-radius: 9px; font-size: 11px; } .good { color: var(--accent); } .bad { color: var(--wrong); }
  label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); } input { width: 12em; max-width: 100%; }
</style>
