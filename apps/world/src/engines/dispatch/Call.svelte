<script lang="ts">
  import { type Answer, type Data, type Named, timeInWords } from '@leitbild/scenario'
  import type { PanelGiven } from '../../views/panel.ts'
  import DeliverTo from './DeliverTo.svelte'
  import { checkedOf, noting, takenBack } from './notes.ts'
  import { bestFirst, offerInWords, offersFrom } from './offers.ts'
  import { besideTheClock, type Call, carriesOf, comeAfter, doesOf, goesAtOnce, inMinutes, labelOf, listIn, type Said, type Unit, waitOf } from './seen.ts'

  /** One call: what is known of it, what can be asked on it, and the units to send. It offers what the role may request and no more. What the
   *  engine tells it would send is chosen until a hand chooses otherwise: one press sends it. */
  const { call, units, said, given }: { call: Call; units: readonly Unit[]; said: Said; given: PanelGiven } = $props()
  const is = $derived(call.is), needs = $derived(listIn<{ what: string; count: number; sent: number; there: number; done: number }>(is.needs)), names = (x: unknown): readonly string[] => (Array.isArray(x) ? x.map(String) : [])
  const sendable = $derived(units.filter(unit => unit.moves && unit.is.does !== 'destroyed' && unit.is.call !== call.name))
  let byHand = $state.raw<readonly string[]>(), note = $state(''), why = $state(''), isSending = $state(false), sentLast = $state.raw<readonly string[]>([])
  const offers = $derived(offersFrom(is['would send'])), suggested = $derived(sendable.filter(unit => offers.suggested.includes(unit.name) && goesAtOnce(unit)).map(({ name }) => name)), chosen = $derived(byHand ?? suggested)
  const busy = $derived(sendable.find(unit => chosen.includes(unit.name) && !goesAtOnce(unit))), closed = $derived(is.does === 'closed')
  const may = (action: string): boolean => given.may(call.name, action)
  const request = noting((...asked) => given.request(...asked), says => { note = says })
  const tell = async (action: string, sent?: Named<Data>): Promise<Answer> => { const answer = await request(call.name, action, sent); sentLast = []; return answer }
  /** Of the units sent here last, those whose order can still be taken back. */
  const backs = $derived(units.filter(({ name, is: its }) => sentLast.includes(name) && its['can be taken back'] === true && given.may(name, 'undo')))
  const takeBack = async (): Promise<void> => {
    const those = backs
    isSending = true
    try {
      const taken: string[] = []
      for (const { name, label } of those) { if (!(await request(name, 'undo')).done) break; taken.push(label) }
      note = takenBack(taken)
    } finally { isSending = false }
  }
  const sendOf = (when?: 'now' | 'after'): Named<Data> => { const drops = when === 'now' ? busy?.is.call : undefined; return { units: chosen, ...(when === undefined ? {} : { when }), ...(typeof drops === 'string' ? { drops } : {}) } }
  /** What the engine said that sending these comes to, as long as the same units are chosen. */
  let checked = $state.raw<{ readonly of: string; readonly says: readonly string[] }>()
  const check = async (): Promise<void> => {
    const { tries } = given, of = chosen.join(' ')
    if (tries === undefined) return
    isSending = true
    try {
      if (busy === undefined) checked = { of, says: [checkedOf(await tries(call.name, 'send', sendOf()))] }
      else checked = { of, says: [`After what it does now: ${checkedOf(await tries(call.name, 'send', sendOf('after')))}`, `Now: ${checkedOf(await tries(call.name, 'send', sendOf('now')))}`] }
    } finally { isSending = false }
  }
  const send = async (when?: 'now' | 'after'): Promise<void> => {
    const those = chosen
    isSending = true
    try { if ((await tell('send', sendOf(when))).done) byHand = undefined, sentLast = those, checked = undefined } finally { isSending = false }
  }
  /** Closing takes a second press, which says whom it frees. */
  let closing = $state(false)
  const frees = $derived([...names(is.there), ...names(is['on the way'])].map(name => labelOf(given, name)))
  const close = (): void => { closing = false; void tell('close', why.trim() === '' ? {} : { why: why.trim() }) }
  const after = $derived(comeAfter(call.name, units, given.time)), here = $derived(units.filter(unit => unit.is.call === call.name))
  const wait = $derived(waitOf(call, given.time)), labels = $derived(chosen.map(name => labelOf(given, name)).join(', '))
  const mark = (name: string): void => { byHand = chosen.includes(name) ? chosen.filter(one => one !== name) : [...chosen, name] }
</script>

<section aria-label={call.label}>
  <h2>{call.label} <span class="quiet">{call.priority}</span></h2>
  <p>{#if besideTheClock(call, wait.says)}{besideTheClock(call, wait.says)}, came{:else}Came{/if} in {timeInWords(Number(is['came in'] ?? 0), given.date, given.time)}; <span class:late={wait.late}>{wait.says}</span>{#if call.ownTarget && call.target !== undefined}; to be reached within {inMinutes(call.target)}{/if}{#if said.carried(is.waiting)}; {said.carried(is.waiting)} waiting{/if}{#if is.kind}; {is.kind}{/if}</p>
  {#each names(is.alerts) as alert, at (at)}<p class="alert" role="alert">{alert}</p>{/each}
  {#if is['told advice']}<p class="advice">Advice: {is['told advice']}</p>{/if}
  {#if needs.length > 0}<ul>{#each needs as need, at (at)}<li>{need.count} {need.what}: {need.there} there, {need.sent} on the way{#if need.done > 0}, {need.done} done{/if}</li>{/each}</ul>{/if}
  <div class="units" aria-live="polite">
  {#if names(is.there).length > 0}<p>There: {names(is.there).map(name => labelOf(given, name)).join(', ')}</p>{/if}
  {#if names(is['on the way']).length > 0}<p>On the way: {names(is['on the way']).map(name => labelOf(given, name)).join(', ')}</p>{/if}
  {#if after !== ''}<p>Comes after what it does now: {after}</p>{/if}
  </div>
  {#each here as unit (unit.name)}<DeliverTo {unit} {units} {given} {request} />{/each}
  {#each listIn<{ text: string; answer?: string }>(is.asked) as one, at (at)}<p><b>{one.text}</b> {one.answer ?? 'Asked. No answer yet.'}</p>{/each}
  {#if !closed}
    {#if may('ask')}<div class="row">{#each listIn<{ id: string; text: string }>(is['may be asked']) as one, at (at)}<button type="button" onclick={() => tell('ask', { question: one.id })}>{one.text}</button>{/each}</div>{/if}
    {#if may('set kind') && said.kinds.length > 0}
      <label>What it is <select value={said.kinds.find(({ label }) => label === is.kind)?.id ?? ''} onchange={event => tell('set kind', { kind: event.currentTarget.value })}><option value="" disabled>Not said yet</option>{#each said.kinds as kind, at (at)}<option value={kind.id}>{kind.label}</option>{/each}</select></label>
    {/if}
    {#if may('send')}
      {#if offers.says}<p class="quiet">{offers.says}</p>{/if}
      {#if byHand !== undefined && suggested.length > 0}<button type="button" onclick={() => { byHand = undefined }}>Choose what is suggested</button>{/if}
      <fieldset><legend>{said.word('units', 'Units')}</legend>
        {#each bestFirst(sendable, offers) as unit (unit.name)}<label class="unit"><input type="checkbox" checked={chosen.includes(unit.name)} onchange={() => mark(unit.name)} /> {unit.label} {#if carriesOf(unit, said)}<span>{carriesOf(unit, said)}</span>{/if} <span class="quiet">{doesOf(unit, said)}{#if typeof unit.is['free at'] === 'number'}, free in {inMinutes(Number(unit.is['free at']) - given.time)}{/if}{offerInWords(offers.of.get(unit.name), unit.label)}</span></label>{:else}<p class="quiet">There is no unit to send.</p>{/each}
      </fieldset>
      {#if busy === undefined}<button type="button" class="send" disabled={chosen.length === 0 || isSending} onclick={() => send()}>{said.word('send', 'Send')} {labels}</button>
      {:else if chosen.length > 1}<p class="quiet">{busy.label} is busy: send it alone.</p>
      {:else}<div class="row"><button type="button" class="send" disabled={isSending} onclick={() => send('after')}>{said.word('send', 'Send')} {labels} after what it does now</button><button type="button" disabled={isSending} onclick={() => send('now')}>Now, and drop that</button></div>{/if}
      {#if given.tries !== undefined && chosen.length > 0 && (busy === undefined || chosen.length === 1)}<div class="row"><button type="button" disabled={isSending} onclick={check}>Check it first</button></div>{/if}
      <div aria-live="polite">{#if checked !== undefined && checked.of === chosen.join(' ')}{#each checked.says as one, at (at)}<p>{one}</p>{/each}{/if}</div>
    {/if}
    {#if may('close')}<div class="row"><input bind:value={why} maxlength="200" placeholder="Why" aria-label="Why it is closed" />{#if closing}<button type="button" class="send" onclick={close}>{frees.length === 0 ? 'Yes, close it' : `Close it and free ${frees.join(', ')}`}</button><button type="button" onclick={() => { closing = false }}>Leave it open</button>{:else}<button type="button" onclick={() => { closing = true }}>{said.word('close', 'Close call')}</button>{/if}</div>{/if}
  {/if}
  <p class="quiet" aria-live="polite">{note}</p>
  {#if backs.length > 0}<div class="row"><button type="button" disabled={isSending} onclick={takeBack}>Take the last order back: {backs.map(({ label }) => label).join(', ')}</button></div>{/if}
</section>

<style>
  section, .units { display: grid; gap: 8px; min-width: 0; } h2 { font-size: 16px; } h2, p, ul { margin: 0; } ul { padding-left: 18px; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; } fieldset { display: grid; gap: 2px; max-height: 240px; overflow: auto; margin: 0; padding: 6px 8px; border: 1px solid var(--edge); border-radius: 6px; }
  button, input:not([type='checkbox']), select { min-height: 32px; } .unit { min-height: 28px; display: flex; align-items: center; gap: 6px; } .send { font-weight: 600; }
  .late, .alert { color: var(--wrong); font-weight: 600; } .advice { padding: 6px 10px; border-left: 4px solid var(--edge); }
</style>
