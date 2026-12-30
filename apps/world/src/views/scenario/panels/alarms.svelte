<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import type { Held } from '@leitbild/view'
  import type { PanelGiven } from '../../panel.ts'
  import { countInWords, differsInWords, expectedInEach, expectedInWords, type Folded, folded, lateInWords, rankOf as rank, type Same, stillFirst, together, unitsInWords } from '../followers.ts'
  import { namesFrom, partOfIn, togetherWith } from '../shown.ts'

  /** Every alarm that the page sees, in one list whatever number of units there are: those that stand or ask for attention, the most pressing
   *  first, each with why and what to do, and with the unit where there is more than one. What its engine expects after another stands closed under that one. The same
   *  alarm in several units is one line, which opens: each unit is acknowledged by itself. */
  const { visual, all, definitions, time, date, may, request, choose, toMap }: PanelGiven = $props()
  type Open = { readonly alarm: Held; readonly unit: string }
  const asks = (alarm: Held): boolean => alarm.variables?.acknowledged === false
  const lists = $derived(togetherWith(visual, all, definitions)), units = $derived(new Map(lists.map(list => [list.name, partOfIn(list, all, definitions)]))), several = $derived(new Set(units.values()).size > 1)
  const open = $derived(lists.flatMap(list => list.contains.flatMap(name => all.get(name) ?? []).map(alarm => ({ alarm, unit: units.get(list.name) ?? '' })))
    .filter(({ alarm }) => alarm.variables?.standing === true || asks(alarm))
    .sort(({ alarm: a }, { alarm: b }) => Number(asks(b)) - Number(asks(a)) || rank(b) - rank(a) || Number(b.variables?.since) - Number(a.variables?.since)))
  const gone = $derived(open.filter(({ alarm }) => alarm.variables?.standing !== true).length)
  const unseen = $derived(open.filter(({ alarm }) => asks(alarm)).length), acknowledgeable = $derived(lists.filter(list => Number(list.variables?.['not acknowledged']) > 0 && may(list.name, 'acknowledge all')))
  const atTime = ({ alarm }: Open): string => (typeof alarm.variables?.since === 'number' ? timeInWords(alarm.variables.since, date, time) : 'not set')
  /** When it came in the first of the units, and in the last where that was at another time. */
  const timesOf = (each: Same<Open>['each']): string => {
    const [first, last] = [Math.min, Math.max].map(of => of(...each.map(({ one }) => Number(one.alarm.variables?.since ?? 0)))).map(at => timeInWords(at, date, time))
    return first === last ? first! : `${first} to ${last}`
  }
  const why = (alarm: Held): string => [alarm.variables?.why === alarm.parameters?.label ? '' : alarm.variables?.why, alarm.parameters?.then].filter(Boolean).join(' ')
  const isSame = (each: Same<Open>['each'], of: (alarm: Held) => unknown): boolean => each.every(({ one }) => of(one.alarm) === of(each[0]!.one.alarm))
</script>

<!-- `inside`: opened from the line of several units, which says already what is the same in all of them. `expected`: opened from the alarm it is expected after. -->
{#snippet row(open: Open, inside?: Same<Open>['each'], expected = false)}
  {@const { alarm, unit } = open}{@const about = namesFrom(alarm, alarm.parameters?.about)[0]}{@const goes = about === undefined ? undefined : toMap?.(about)}
  <span>{expected ? (alarm.variables?.standing === true ? 'Stands since ' : 'Gone, came ') : ''}{atTime(open)}</span> {#if inside !== undefined}<strong>{unit}</strong>{:else}{#if several}<span>{unit}</span>{/if} <strong>{alarm.parameters?.label}</strong>{/if} <span class="quiet">{inside === undefined ? alarm.parameters?.priority : alarm.variables?.standing === true ? 'stands' : 'gone'}{inside === undefined && !expected && alarm.variables?.standing !== true ? ', gone' : ''}</span>{#if alarm.variables?.['came first'] === true}{' '}<b class="first">came first</b>{/if}
  {#if inside === undefined || !isSame(inside, why)}<p>{why(alarm)}</p>{/if}
  {#if lateInWords([alarm], time) !== undefined}<p>{lateInWords([alarm], time)}</p>{/if}
  {#if alarm.variables?.['not reset because']}<p class="quiet">Not reset yet: {alarm.variables['not reset because']}</p>{/if}
  <div>
    {#if asks(alarm) && may(alarm.name, 'acknowledge')}<button type="button" onclick={() => request(alarm.name, 'acknowledge')}>Acknowledge</button>{/if}
    {#if alarm.variables?.['can be reset'] === true && may(alarm.name, 'reset')}<button type="button" onclick={() => request(alarm.name, 'reset')}>Reset</button>{/if}
    {#if about !== undefined && all.has(about)}<button type="button" onclick={() => choose(about)}>Show</button>{/if}
    {#if goes !== undefined}<button type="button" onclick={goes}>On the map</button>{/if}
  </div>
{/snippet}

{#snippet withThose({ one, follow }: Folded<Open>, inside?: Same<Open>['each'])}
  {@render row(one, inside)}
  {#if follow.length > 0}<details><summary>{expectedInWords(one, follow)}</summary><ul>{#each stillFirst(follow) as each (each.alarm.name)}<li class:asks={asks(each.alarm)}>{@render row(each, undefined, true)}</li>{/each}</ul></details>{/if}
{/snippet}

{#snippet inSeveral(each: Same<Open>['each'])}
  {@const { alarm } = each[0]!.one}{@const unseenIn = each.filter(({ one }) => asks(one.alarm)).length}{@const differs = differsInWords(each)}{@const expected = expectedInEach(each)}{@const late = lateInWords(each.map(({ one }) => one.alarm), time, each.map(({ one }) => one.unit))}{@const first = each.filter(({ one }) => one.alarm.variables?.['came first'] === true)}
  <span>{timesOf(each)}</span> <span>{unitsInWords(each.map(({ one }) => one.unit))}</span> <strong>{alarm.parameters?.label}</strong> <span class="quiet">{alarm.parameters?.priority}{differs !== undefined ? `, ${differs}` : alarm.variables?.standing === true ? '' : ', gone'}</span>{#if first.length > 0}{' '}<b class="first">came first{first.length < each.length ? ` in ${unitsInWords(first.map(({ one }) => one.unit))}` : ''}</b>{/if}
  {#if isSame(each, why)}<p>{why(alarm)}</p>{/if}
  {#if late !== undefined}<p>{late}</p>{/if}
  {#if expected !== undefined}<p class="quiet">{expected}</p>{/if}
  <details><summary>{unseenIn === 0 ? 'Each unit: all acknowledged' : `Each unit: ${unseenIn} of ${each.length} not acknowledged`}</summary><ul>{#each each as its (its.one.alarm.name)}<li class:asks={asks(its.one.alarm)}>{@render withThose(its, each)}</li>{/each}</ul></details>
{/snippet}

<h2>Alarms</h2>
{#if open.length === 0}<p class="quiet">None stands.</p>
{:else}
  <p class="quiet">{countInWords(open.length - gone, gone, unseen)}</p>
  {#snippet allOf(its: readonly Held[], words: string)}<button type="button" onclick={() => { for (const list of its) void request(list.name, 'acknowledge all') }}>{words}</button>{/snippet}
  {#if unseen > 1 && acknowledgeable.length > 0}
    {#if several}<details><summary>Acknowledge all of one unit</summary><div class="all">{#each [...new Set(acknowledgeable.map(({ name }) => units.get(name) ?? ''))] as unit (unit)}{@render allOf(acknowledgeable.filter(({ name }) => (units.get(name) ?? '') === unit), unit)}{/each}</div></details>
    {:else}<div>{@render allOf(acknowledgeable, 'Acknowledge all')}</div>{/if}
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <ul tabindex="0" aria-label="Open alarms">
    {#each together(folded(open)) as { key, each } (key)}
      <li class:asks={each.some(({ one, follow }) => asks(one.alarm) || (each.length > 1 && follow.some(({ alarm }) => asks(alarm))))}>
        {#if each.length === 1}{@render withThose(each[0]!)}{:else}{@render inSeveral(each)}{/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  h2 { font-size: 16px; } p { margin: 0; overflow-wrap: anywhere; } ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; max-height: 40vh; overflow: auto; } span { font-variant-numeric: tabular-nums; }
  li { padding-left: 8px; border-left: 2px solid transparent; } .asks { border-left-color: currentColor; }
  details ul { max-height: none; margin-top: 8px; } summary { cursor: pointer; } .all { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; } .all button { white-space: normal; } .first { font-size: 12px; }
</style>
