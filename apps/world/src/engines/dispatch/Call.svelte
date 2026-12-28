<script lang="ts">
  import type { Answer, Data, Named } from '@leitbild/scenario'
  import type { PanelGiven } from '../../views/panel.ts'
  import { timeInWords } from '../../views/visuals.ts'
  import { type Call, doesOf, inMinutes, isBusy, labelOf, listIn, type Said, type Unit } from './seen.ts'

  /** One call: what is known of it, what can be asked on it, and the units to send. It offers what the role may request and no more. */
  const { call, units, said, given }: { call: Call; units: readonly Unit[]; said: Said; given: PanelGiven } = $props()
  type Offered = { readonly name: string; readonly label: string; readonly seconds?: number }
  const is = $derived(call.is), needs = $derived(listIn<{ what: string; count: number; sent: number; there: number; done: number }>(is.needs)), names = (x: unknown): readonly string[] => (Array.isArray(x) ? x.map(String) : [])
  const sendable = $derived(units.filter(unit => unit.moves && unit.is.does !== 'destroyed' && unit.is.call !== call.name))
  let chosen = $state<readonly string[]>([]), told = $state(''), why = $state('')
  const busy = $derived(sendable.find(unit => chosen.includes(unit.name) && isBusy(unit))), closed = $derived(is.does === 'closed')
  const may = (action: string): boolean => given.may(call.name, action)
  const tell = async (action: string, sent?: Named<Data>): Promise<Answer> => { const answer = await given.request(call.name, action, sent); told = answer.done ? answer.told ?? '' : ''; return answer }
  const send = async (when?: 'now' | 'after'): Promise<void> => {
    const drops = when === 'now' ? busy?.is.call : undefined
    if ((await tell('send', { units: chosen, ...(when === undefined ? {} : { when }), ...(typeof drops === 'string' ? { drops } : {}) })).done) chosen = []
  }
  /** What is suggested is chosen in the list, and sent by a hand. */
  const suggest = async (action: 'suggest' | 'propose'): Promise<void> => {
    const answer = await tell(action)
    if (answer.done) chosen = ((answer.tells as { readonly units?: readonly Offered[] } | undefined)?.units ?? []).map(({ name }) => name)
  }
  const mark = (name: string): void => { chosen = chosen.includes(name) ? chosen.filter(one => one !== name) : [...chosen, name] }
</script>

<section aria-label={call.label}>
  <h2>{call.label} <span class="quiet">{call.priority}</span></h2>
  <p>{is.does}, came in {timeInWords(Number(is['came in'] ?? 0), given.date, given.time)}{#if typeof is['reached at'] === 'number'}, first unit there after {inMinutes(is['reached at'] - Number(is['came in'] ?? 0))}{/if}{#if said.carried(is.waiting)}; {said.carried(is.waiting)} waiting{/if}{#if is.kind}; {is.kind}{/if}</p>
  {#each names(is.alerts) as alert (alert)}<p class="alert" role="alert">{alert}</p>{/each}
  {#if is['told advice']}<p class="advice">Advice: {is['told advice']}</p>{/if}
  {#if needs.length > 0}<ul>{#each needs as need (need.what)}<li>{need.count} {need.what}: {need.there} there, {need.sent} on the way{#if need.done > 0}, {need.done} done{/if}</li>{/each}</ul>{/if}
  {#if names(is.there).length > 0}<p>There: {names(is.there).map(name => labelOf(given, name)).join(', ')}</p>{/if}
  {#if names(is['on the way']).length > 0}<p>On the way: {names(is['on the way']).map(name => labelOf(given, name)).join(', ')}</p>{/if}
  {#each listIn<{ text: string; answer?: string }>(is.asked) as one (one.text)}<p><b>{one.text}</b> {one.answer ?? 'Asked. No answer yet.'}</p>{/each}
  {#if !closed}
    {#if may('ask')}<div class="row">{#each listIn<{ id: string; text: string }>(is['may be asked']) as one (one.id)}<button type="button" onclick={() => tell('ask', { question: one.id })}>{one.text}</button>{/each}</div>{/if}
    {#if may('set kind') && said.kinds.length > 0}
      <label>What it is <select value={said.kinds.find(({ label }) => label === is.kind)?.id ?? ''} onchange={event => tell('set kind', { kind: event.currentTarget.value })}><option value="" disabled>Not said yet</option>{#each said.kinds as kind (kind.id)}<option value={kind.id}>{kind.label}</option>{/each}</select></label>
      {#if is.kind}<button type="button" onclick={() => suggest('propose')}>Choose what is proposed for that</button>{/if}
    {/if}
    {#if may('send')}
      {#if said.suggests}<button type="button" onclick={() => suggest('suggest')}>Suggest units</button>{/if}
      <fieldset><legend>{said.word('units', 'Units')}</legend>
        {#each sendable as unit (unit.name)}<label class="unit"><input type="checkbox" checked={chosen.includes(unit.name)} onchange={() => mark(unit.name)} /> {unit.label} <span class="quiet">{doesOf(unit, said)}{#if typeof unit.is['free at'] === 'number'}, free in {inMinutes(Number(unit.is['free at']) - given.time)}{/if}</span></label>{:else}<p class="quiet">There is no unit to send.</p>{/each}
      </fieldset>
      {#if busy === undefined}<button type="button" class="send" disabled={chosen.length === 0} onclick={() => send()}>{said.word('send', 'Send')}</button>
      {:else if chosen.length > 1}<p class="quiet">{busy.label} is busy: send it alone.</p>
      {:else}<div class="row"><button type="button" class="send" onclick={() => send('after')}>After what it does now</button><button type="button" onclick={() => send('now')}>Now, and drop that</button></div>{/if}
    {/if}
    {#if may('close')}<div class="row"><input bind:value={why} maxlength="200" placeholder="Why" aria-label="Why it is closed" /><button type="button" onclick={() => tell('close', why.trim() === '' ? {} : { why: why.trim() })}>{said.word('close', 'Close call')}</button></div>{/if}
  {/if}
  <p class="quiet" aria-live="polite">{told}</p>
</section>

<style>
  section { display: grid; gap: 8px; min-width: 0; } h2 { font-size: 16px; } h2, p, ul { margin: 0; } ul { padding-left: 18px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; } fieldset { display: grid; gap: 2px; max-height: 240px; overflow: auto; margin: 0; padding: 6px 8px; border: 1px solid var(--edge); border-radius: 6px; }
  button, input:not([type='checkbox']), select { min-height: 32px; } .unit { min-height: 28px; display: flex; align-items: center; gap: 6px; } .send { font-weight: 600; }
  .alert { color: var(--wrong); font-weight: 600; } .advice { padding: 6px 10px; border-left: 4px solid var(--edge); }
</style>
