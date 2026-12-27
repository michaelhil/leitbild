<script lang="ts">
  import type { Data } from '@leitbild/scenario'
  import type { Held } from '../../../views/held.ts'
  import type { PanelGiven } from '../../../views/panel.ts'
  import { namesFrom } from '../../../views/scenario/shown.ts'
  import { inWords, timeInWords } from '../../../views/visuals.ts'

  /** A procedure: the step it is in with its lines to mark, the ways on with what each checks now, and the steps that are over. */
  const { held, follows, all, date, may, request }: PanelGiven = $props()
  const MET: Readonly<Record<string, string>> = { yes: 'met', 'not yet': 'met, not for long enough', no: 'not met', unknown: 'not known', 'not checked': 'yours to judge' }
  const last = (name: string): string => name.slice(name.lastIndexOf('/') + 1)
  const said = (one: Held, name: string): string => String(one.parameters?.[name] ?? '')
  const inside = (one: Held): readonly Held[] => one.contains.flatMap(name => all.get(name) ?? []).sort((a, b) => Number(a.parameters?.number ?? 0) - Number(b.parameters?.number ?? 0) || (a.name < b.name ? -1 : 1))
  const readOf = (check: Held): string => inWords((check.variables?.reads as { readonly is?: Data } | null | undefined)?.is, said(check, 'unit') || undefined)

  const steps = $derived(inside(held)), now = $derived(all.get(namesFrom(held, follows.step)[0] ?? '')), lines = $derived((now?.parameters?.does ?? []) as readonly string[])
  const done = $derived((now?.variables?.done ?? []) as readonly number[]), ways = $derived(now === undefined ? [] : inside(now))
  let why = $state('')
  const confirm = async (step: string, way?: string): Promise<void> => {
    const answer = await request(step, 'confirm', { ...(way === undefined ? {} : { way }), ...(why.trim() === '' ? {} : { why }) })
    if (answer.done) why = ''
  }
</script>

<h2>{follows.label}</h2>
{#if now === undefined}
  <p>{follows.progress === 'at its end' ? `It is at its end.${follows['goes on in'] ? ` Go on in: ${String(follows['goes on in'])}.` : ''}` : follows.progress === 'stopped' ? `It was stopped. ${String(follows.why ?? '')}` : follows.applies}</p>
  {#if may(held.name, 'begin')}<div><button type="button" onclick={() => request(held.name, 'begin')}>{follows.progress === 'not begun' ? 'Begin' : 'Begin again'}</button></div>{/if}
{:else}
  <h3>Step {steps.findIndex(step => step.name === now.name) + 1} of {steps.length}: {said(now, 'label')}</h3>
  {#each (now.parameters?.cautions ?? []) as readonly string[] as caution (caution)}<p class="caution">{caution}</p>{/each}
  {#if lines.length > 0}
    <ol>{#each lines as line, i (i)}<li><label><input type="checkbox" checked={done.includes(i + 1)} disabled={!may(now.name, 'mark')} onchange={event => request(now.name, 'mark', { line: i + 1, done: event.currentTarget.checked })} /> {line}</label></li>{/each}</ol>
  {/if}
  {#each ways as way (way.name)}
    <section aria-label={said(way, 'label')}>
      <strong>{said(way, 'label')}</strong> <span class="quiet">{MET[String(way.variables?.met)]}</span>
      {#if said(way, 'because')}<p class="quiet">{said(way, 'because')}</p>{/if}
      {#if way.contains.length > 0}<table><tbody>{#each inside(way) as check (check.name)}<tr><th scope="row">{said(check, 'label')}</th><td>{readOf(check)}</td><td>{MET[String(check.variables?.met)]}</td></tr>{/each}</tbody></table>{/if}
      {#if may(now.name, 'confirm')}<div><button type="button" onclick={() => confirm(now.name, last(way.name))}>Confirm and go this way</button></div>{/if}
    </section>
  {/each}
  {#if may(now.name, 'confirm')}
    <label>Why, if something is open <input type="text" bind:value={why} /></label>
    {#if ways.length === 0}<div><button type="button" onclick={() => confirm(now.name)}>Confirm</button></div>{/if}
  {/if}
{/if}
{#if steps.some(step => typeof step.variables?.['over at'] === 'number')}
  <ul class="quiet">{#each steps as step (step.name)}{#if typeof step.variables?.['over at'] === 'number'}<li>{timeInWords(step.variables['over at'], date)} {said(step, 'label')}{step.variables.why ? `: ${String(step.variables.why)}` : ''}</li>{/if}{/each}</ul>
{/if}
{#if follows.source}<p class="quiet">{follows.source}</p>{/if}

<style>
  h2 { font-size: 16px; } h3 { font-size: 14px; margin: 0; } p { margin: 0; overflow-wrap: anywhere; } ol, ul { margin: 0; padding-left: 20px; }
  .caution { font-weight: 700; } section { display: grid; gap: 4px; padding: 6px 0; border-top: 1px solid currentColor; }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; } th, td { padding: 2px 8px 2px 0; text-align: left; font-weight: 400; vertical-align: top; }
</style>
