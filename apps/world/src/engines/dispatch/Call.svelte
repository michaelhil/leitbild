<script lang="ts">
  import { type Answer, type Data, type Named, timeInWords } from '@leitbild/scenario'
  import { untrack } from 'svelte'
  import type { PanelGiven } from '../../views/panel.ts'
  import { bestFirst, offerInWords, offersFrom } from './offers.ts'
  import { type Call, carriesOf, doesOf, inMinutes, isFree, labelOf, listIn, type Said, type Unit, waitOf } from './seen.ts'

  /** One call: what is known of it, what can be asked on it, and the units to send. It offers what the role may request and no more. What to send
   *  is asked as soon as the call is open, and what the engine suggests is chosen already: one press sends it. */
  const { call, units, said, given }: { call: Call; units: readonly Unit[]; said: Said; given: PanelGiven } = $props()
  const is = $derived(call.is), needs = $derived(listIn<{ what: string; count: number; sent: number; there: number; done: number }>(is.needs)), names = (x: unknown): readonly string[] => (Array.isArray(x) ? x.map(String) : [])
  const sendable = $derived(units.filter(unit => unit.moves && unit.is.does !== 'destroyed' && unit.is.call !== call.name))
  let chosen = $state.raw<readonly string[]>([]), told = $state(''), why = $state(''), advised = $state(''), offers = $state.raw(offersFrom(undefined)), isSending = $state(false), byHand = false
  const busy = $derived(sendable.find(unit => chosen.includes(unit.name) && !isFree(unit))), closed = $derived(is.does === 'closed')
  const may = (action: string): boolean => given.may(call.name, action)
  const tell = async (action: string, sent?: Named<Data>): Promise<Answer> => { const answer = await given.request(call.name, action, sent); told = answer.done ? answer.told ?? '' : ''; return answer }
  const send = async (when?: 'now' | 'after'): Promise<void> => {
    const drops = when === 'now' ? busy?.is.call : undefined
    isSending = true
    try { if ((await tell('send', { units: chosen, ...(when === undefined ? {} : { when }), ...(typeof drops === 'string' ? { drops } : {}) })).done) chosen = [], byHand = false } finally { isSending = false }
  }
  /** Whom to ask what to send: by its needs, or where the desk finds those out for itself by the kind it was given. */
  const asks = $derived(closed || !may('send') ? undefined : said.suggests && may('suggest') ? 'suggest' : is.kind && may('propose') ? 'propose' : undefined)
  let last = 0
  /** What is suggested is chosen in the list, but for what a hand chose there since. */
  const suggest = async (action: 'suggest' | 'propose'): Promise<void> => {
    const now = last += 1, answer = await given.request(call.name, action)
    if (now !== last) return
    advised = answer.done ? answer.told ?? '' : '', offers = offersFrom(answer.done ? answer.tells : undefined)
    if (!byHand) chosen = offers.suggested.filter(name => sendable.some(unit => unit.name === name))
  }
  /** It is asked again when the call has other units or another kind, and when one that was suggested is free no more. */
  const asked = $derived(asks === undefined ? '' : [asks, is.kind, ...names(is.there), ...names(is['on the way'])].join(' ')), gone = $derived(sendable.filter(unit => offers.suggested.includes(unit.name) && !isFree(unit)).map(({ name }) => name).join(' '))
  let hadAsked = '', hadGone = ''
  $effect(() => {
    const action = asks, isNew = asked !== hadAsked, isGone = gone !== '' && gone !== hadGone
    hadAsked = asked, hadGone = gone
    if (action !== undefined && (isNew || isGone)) untrack(() => { void suggest(action) })
  })
  const wait = $derived(waitOf(call, given.time)), labels = $derived(chosen.map(name => labelOf(given, name)).join(', '))
  const mark = (name: string): void => { byHand = true, chosen = chosen.includes(name) ? chosen.filter(one => one !== name) : [...chosen, name] }
</script>

<section aria-label={call.label}>
  <h2>{call.label} <span class="quiet">{call.priority}</span></h2>
  <p>{is.does}, came in {timeInWords(Number(is['came in'] ?? 0), given.date, given.time)}; <span class:late={wait.late}>{wait.says}</span>{#if said.carried(is.waiting)}; {said.carried(is.waiting)} waiting{/if}{#if is.kind}; {is.kind}{/if}</p>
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
    {/if}
    {#if may('send')}
      {#if advised}<p class="quiet" aria-live="polite">{advised}</p>{/if}
      <fieldset><legend>{said.word('units', 'Units')}</legend>
        {#each bestFirst(sendable, offers) as unit (unit.name)}<label class="unit"><input type="checkbox" checked={chosen.includes(unit.name)} onchange={() => mark(unit.name)} /> {unit.label} {#if carriesOf(unit, said)}<span>{carriesOf(unit, said)}</span>{/if} <span class="quiet">{doesOf(unit, said)}{#if typeof unit.is['free at'] === 'number'}, free in {inMinutes(Number(unit.is['free at']) - given.time)}{/if}{offerInWords(offers.of.get(unit.name), unit.label)}</span></label>{:else}<p class="quiet">There is no unit to send.</p>{/each}
      </fieldset>
      {#if busy === undefined}<button type="button" class="send" disabled={chosen.length === 0 || isSending} onclick={() => send()}>{said.word('send', 'Send')} {labels}</button>
      {:else if chosen.length > 1}<p class="quiet">{busy.label} is busy: send it alone.</p>
      {:else}<div class="row"><button type="button" class="send" disabled={isSending} onclick={() => send('after')}>{said.word('send', 'Send')} {labels} after what it does now</button><button type="button" disabled={isSending} onclick={() => send('now')}>Now, and drop that</button></div>{/if}
    {/if}
    {#if may('close')}<div class="row"><input bind:value={why} maxlength="200" placeholder="Why" aria-label="Why it is closed" /><button type="button" onclick={() => tell('close', why.trim() === '' ? {} : { why: why.trim() })}>{said.word('close', 'Close call')}</button></div>{/if}
  {/if}
  <p class="quiet" aria-live="polite">{told}</p>
</section>

<style>
  section { display: grid; gap: 8px; min-width: 0; } h2 { font-size: 16px; } h2, p, ul { margin: 0; } ul { padding-left: 18px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; } fieldset { display: grid; gap: 2px; max-height: 240px; overflow: auto; margin: 0; padding: 6px 8px; border: 1px solid var(--edge); border-radius: 6px; }
  button, input:not([type='checkbox']), select { min-height: 32px; } .unit { min-height: 28px; display: flex; align-items: center; gap: 6px; } .send { font-weight: 600; }
  .late, .alert { color: var(--wrong); font-weight: 600; } .advice { padding: 6px 10px; border-left: 4px solid var(--edge); }
</style>
