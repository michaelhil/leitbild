<script lang="ts">
  import { tick } from 'svelte'
  import { type Answer, type Data, timeInWords } from '@leitbild/scenario'
  import { type Held, saidBy } from '@leitbild/view'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { intoView } from '../../../views/into-view.ts'
  import Long from '../../../views/scenario/Long.svelte'
  import { titled } from '../../../views/scenario/long.ts'
  import { namesFrom, offersOf, takenInAt } from '../../../views/scenario/shown.ts'
  import { inWords } from '../../../views/visuals.ts'
  import Steps from '../Steps.svelte'
  import { openOn } from '../open.ts'
  import { areNumbered, inOrder, isForOpen, leftOpen, stepsSeen } from '../steps.ts'
  import { unreadOf } from './unread.ts'

  /** A procedure: the step it is in with its lines to mark, the ways on with what each checks now, and the steps that are over. */
  const { held, follows, all, definitions, time, date, may, request, ask, choose }: PanelGiven = $props()
  const MET: Readonly<Record<string, string>> = { yes: 'met', 'not yet': 'met, not for long enough', no: 'not met', unknown: 'not known', 'not checked': 'yours to judge' }
  const last = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
  const said = (one: Held, name: string): string => String(one.parameters?.[name] ?? '')
  const inside = (one: Held): readonly Held[] => inOrder(one, all)
  const readOf = (check: Held): string => inWords((check.variables?.reads as { readonly is?: Data } | null | undefined)?.is, said(check, 'unit') || undefined)

  const steps = $derived(inside(held)), now = $derived(all.get(namesFrom(held, follows.step)[0] ?? '')), lines = $derived((now?.parameters?.does ?? []) as readonly string[])
  const done = $derived((now?.variables?.done ?? []) as readonly number[]), ways = $derived(now === undefined ? [] : inside(now))
  const otherwise = $derived((now?.parameters?.otherwise ?? []) as readonly string[]), always = $derived((follows.always ?? []) as readonly string[])
  const because = $derived((now?.parameters?.because ?? []) as readonly string[]), limits = $derived((follows.because ?? []) as readonly string[])
  type Look = { readonly label: string; readonly variable?: string; readonly unit?: string }
  const looks = $derived(((now?.parameters?.reads as { readonly list?: readonly Look[] } | undefined)?.list ?? [])), about = $derived(namesFrom(held, follows.about)[0])
  /** The component a reading is of, where this role sees it: its card opens from here. */
  const partOf = ({ variable }: Look): string | undefined => { const name = variable === undefined ? undefined : `${about}/${variable.slice(0, variable.lastIndexOf('.'))}`; return name !== undefined && all.has(name) ? name : undefined }
  const readBy = (check: Held): string | undefined => { const name = check.contains.length > 0 ? undefined : namesFrom(check, check.connected as Data | undefined)[0]; return name !== undefined && all.has(name) ? name : undefined }
  const seen = ({ variable, unit }: Look): string => {
    if (variable === undefined) return 'read nowhere here'
    const dot = variable.lastIndexOf('.')
    return inWords(all.get(`${about}/${variable.slice(0, dot)}`)?.variables?.[variable.slice(dot + 1)], unit)
  }
  /** Where it goes on: the shelf it stands in may offer that one, and the step to begin at stands behind its label. */
  const shelf = $derived(takenInAt(held, all)), offers = $derived(offersOf(shelf, definitions))
  const next = $derived.by(() => { const [label, at] = String(follows['goes on in'] ?? '').split(', at the step '); const offer = offers.find(one => one.label === label); return offer === undefined ? undefined : { ...offer, at } })
  const goOn = async (): Promise<void> => {
    if (shelf === undefined || next === undefined) return
    const there = await openOn(shelf.name, next.of, all, request)
    if (there !== undefined && all.get(there)?.variables?.progress !== 'under way') await request(there, 'begin', next.at === undefined ? {} : { at: next.at })
  }
  /** px: how much room it has here. Where there is enough, all its steps stand beside the one it is in; else they are opened under it. */
  const ROOM = 560
  let room = $state(0)
  const seenSteps = $derived(stepsSeen(held, follows.step, all)), isWide = $derived(room >= ROOM)
  let why = $state(''), first = $state('')
  /** The confirming that was refused last: why stands beside the button that was pressed, and what is still open is read anew as it is done. */
  let refused = $state.raw<{ readonly step: string; readonly way: string | undefined; readonly answer: Answer }>()
  const confirm = async (step: string, way?: string): Promise<void> => {
    const answer = await ask(step, 'confirm', { ...(way === undefined ? {} : { way: last(way) }), ...(why.trim() === '' ? {} : { why }) })
    refused = answer.done ? undefined : { step, way, answer }
    if (answer.done) why = '', left = step
  }
  const isRefused = $derived(refused !== undefined && refused.step === now?.name && isForOpen(refused.answer))
  let boxes = $state<(HTMLElement | undefined)[]>([]), whyAt = $state<HTMLElement>(), headAt = $state<HTMLElement>()
  /** The step that was confirmed here: the next one begins above the button that was pressed, and its heading comes into sight. */
  let left = $state.raw<string>()
  $effect(() => { const is = now?.name; if (left !== undefined && is !== left) { left = undefined; void tick().then(() => { if (headAt !== undefined) intoView(headAt) }) } })
  const goTo = (there: HTMLElement | undefined): void => { there?.scrollIntoView({ block: 'center' }); there?.focus({ preventScroll: true }) }
</script>

{#snippet read(label: string, part: string | undefined)}
  {#if part === undefined}{label}{:else}<button type="button" class="reading" title="Show the card of what this is read of" onclick={() => choose(part)}>{label}</button>{/if}
{/snippet}

{#snippet checked(check: Held, deep: number)}
  <tr><th scope="row" style:padding-left={`${deep * 12}px`}>{@render read(said(check, 'label'), readBy(check))}</th><td>{check.contains.length > 0 ? '' : readOf(check)}</td><td>{MET[String(check.variables?.met)]}</td></tr>
  {@const unread = unreadOf(check, all, definitions)}
  {#if unread !== undefined}<tr><td colspan="3" class="quiet" style:padding-left={`${(deep + 1) * 12}px`}>{unread}</td></tr>{/if}
  {#each inside(check) as one (one.name)}{@render checked(one, deep + 1)}{/each}
{/snippet}

{#snippet refusal(step: Held, way?: Held)}
  {#if refused !== undefined && refused.step === step.name && refused.way === way?.name}
    {@const open = leftOpen(step, way)}
    {#if !isForOpen(refused.answer)}<p class="wrong" role="alert">{saidBy(refused.answer)}</p>
    {:else if open.lines.length > 0 || open.unmet}
      <div class="refusal" role="alert">
        <p class="wrong">Not confirmed.{#if open.lines.length > 0}{' '}{open.lines.length === 1 ? 'This is not ticked:' : 'These are not ticked:'}{/if}</p>
        {#if open.lines.length > 0}<ul>{#each open.lines as line, i (i)}<li><button type="button" class="reading" title="Go to its box" onclick={() => goTo(boxes[line.at])}>{line.says}</button></li>{/each}</ul>{/if}
        {#if open.unmet}<p>What this way reads: {MET[String(way?.variables?.met)]}.</p>{/if}
        <p>Do it, or <button type="button" class="reading" onclick={() => goTo(whyAt)}>say why you confirm it all the same</button>.</p>
      </div>
    {/if}
  {/if}
{/snippet}

{#snippet reasons(title: string, paragraphs: readonly string[])}
  {#if paragraphs.length > 0}<details><summary>{title}</summary><Long>{#each paragraphs as paragraph, i (i)}{@const said = titled(paragraph)}{#if said.title !== undefined}<h4>{said.title}</h4>{/if}<p>{said.text}</p>{/each}</Long></details>{/if}
{/snippet}

<header bind:this={headAt}><h2>{follows.label}</h2>{#if may(held.name, 'take out')}<button type="button" onclick={() => request(held.name, 'take out')}>Close</button>{/if}</header>
<div class="both" class:wide={isWide} bind:clientWidth={room}><div class="part">
{#if now === undefined}
  <p>{follows.progress === 'at its end' ? `It is at its end.${follows['goes on in'] ? ` Go on in: ${String(follows['goes on in'])}.` : ''}` : follows.progress === 'stopped' ? `It was stopped. ${String(follows.why ?? '')}` : follows.applies}</p>
  {#if follows.progress === 'at its end' && next !== undefined && shelf !== undefined && may(shelf.name, 'take in')}<div><button type="button" onclick={goOn}>Go on in {next.label}</button></div>{/if}
  {#if may(held.name, 'begin')}<div><button type="button" onclick={() => request(held.name, 'begin', first === '' ? {} : { at: first })}>{follows.progress === 'not begun' ? 'Begin' : 'Begin again'}</button>
    <label>at <select bind:value={first}><option value="">the first step</option>{#each steps.slice(1) as step (step.name)}<option value={last(step.name)}>{said(step, 'label')}</option>{/each}</select></label></div>{/if}
{:else}
  <h3>Step {steps.findIndex(step => step.name === now.name) + 1} of {steps.length}: {said(now, 'label')}</h3>
  {#each (now.parameters?.cautions ?? []) as readonly string[] as caution, at (at)}<p class="caution">{caution}</p>{/each}
  {#if lines.length > 0}
    <ol>{#each lines as line, i (i)}<li class:open={isRefused && !done.includes(i + 1)}><label><input type="checkbox" bind:this={boxes[i]} checked={done.includes(i + 1)} disabled={!may(now.name, 'mark')} onchange={event => request(now.name, 'mark', { line: i + 1, done: event.currentTarget.checked })} /> {line}</label></li>{/each}</ol>
  {/if}
  {#key now.name}{#if otherwise.length > 0}<details><summary>If something is not so</summary><Long><ul class:numbered={areNumbered(otherwise)}>{#each otherwise as line, i (i)}<li>{line}</li>{/each}</ul></Long></details>{/if}{/key}
  {#key now.name}{@render reasons('Why', because)}{/key}
  {#if looks.length > 0}<table><tbody>{#each looks as look, i (i)}<tr><th scope="row">{@render read(look.label, partOf(look))}</th><td>{seen(look)}</td></tr>{/each}</tbody></table>{/if}
  {#each ways as way (way.name)}
    <section aria-label={said(way, 'label')}>
      <strong>{said(way, 'label')}</strong> <span class="quiet">{MET[String(way.variables?.met)]}</span>
      {#if said(way, 'because')}<Long><p class="quiet">{said(way, 'because')}</p></Long>{/if}
      {#if way.contains.length > 0}<table><tbody>{#each inside(way) as check (check.name)}{@render checked(check, 0)}{/each}</tbody></table>{/if}
      {#each (way.parameters?.['to judge'] ?? []) as readonly string[] as line, i (i)}<p>Yours to judge: {line}</p>{/each}
      {#if may(now.name, 'confirm')}<div><button type="button" onclick={() => confirm(now.name, way.name)}>Confirm and go this way</button></div>{@render refusal(now, way)}{/if}
    </section>
  {/each}
  {#if may(now.name, 'confirm')}
    <label>Why, if something is open <input type="text" bind:value={why} bind:this={whyAt} /></label>
    {#if ways.length === 0}<div><button type="button" onclick={() => confirm(now.name)}>Confirm</button></div>{@render refusal(now)}{/if}
  {/if}
{/if}
{#if always.length > 0 && now !== undefined}<details><summary>In every step</summary><Long><ul>{#each always as line, i (i)}<li>{line}</li>{/each}</ul></Long></details>{/if}
{@render reasons('Where its limits come from', limits)}
{#if steps.some(step => typeof step.variables?.['over at'] === 'number')}
  <ul class="quiet">{#each steps as step (step.name)}{#if typeof step.variables?.['over at'] === 'number'}<li>{timeInWords(step.variables['over at'], date, time)} {said(step, 'label')}{step.variables.why ? `: ${String(step.variables.why)}` : ''}</li>{/if}{/each}</ul>
{/if}
</div>
{#if isWide}<section class="part all" aria-label="All steps"><h3>All steps</h3><Steps steps={seenSteps} {time} {date} /></section>
{:else if steps.length > 0}<details><summary>All steps <span class="quiet">{steps.length}</span></summary><Steps steps={seenSteps} {time} {date} /></details>{/if}</div>
{#if follows.source}<p class="quiet">{follows.source}</p>{/if}

<style>
  .both, .part { display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 8px; min-width: 0; } .wide { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 24px; } .all { padding: 0; border-top: 0; }
  header { display: flex; gap: 12px; align-items: center; justify-content: space-between; } select { max-width: 100%; }
  h2 { font-size: 16px; } h3 { font-size: 14px; margin: 0; } p { margin: 0; overflow-wrap: anywhere; } ol, ul { margin: 0; padding-left: 20px; }
  /* Its lines begin with a number of their own. */
  .numbered { list-style: none; padding-left: 0; }
  .refusal { display: grid; gap: 4px; padding-left: 10px; border-left: 4px solid var(--wrong); } .open { color: var(--wrong); font-weight: 600; }
  h4 { font-size: 13px; margin: 6px 0 0; } .caution { font-weight: 700; } section { display: grid; gap: 4px; padding: 6px 0; border-top: 1px solid currentColor; }
  /* A reading is a line of a table, and what is pressed in it is its words. */
  .reading { padding: 0; border: 0; min-height: 24px; background: none; color: inherit; font: inherit; text-align: left; white-space: normal; text-decoration: underline dotted; text-underline-offset: 3px; cursor: pointer; } .reading:hover { text-decoration-style: solid; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; } th, td { padding: 2px 8px 2px 0; text-align: left; font-weight: 400; vertical-align: top; }
</style>
