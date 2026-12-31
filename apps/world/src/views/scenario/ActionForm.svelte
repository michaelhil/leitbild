<script lang="ts">
  import { type ActionSpec, type Data, type Named, sortOf } from '@leitbild/scenario'
  import { calledBy } from '../visuals.ts'
  import { amongOf, endsBeside, inChoice, isHeldBack, isList, sentFrom, unitBeside, written } from './changes.ts'
  import ListField from './ListField.svelte'

  /** One action as a definition says it: a button, and a field for each data sent with it. One that says what is lost by it asks once before it is requested: its button
   *  stays where it is and takes a second press, so that a trip in a hurry is two presses in one place. `now`: what a field begins with. */
  const { action, called, spec, now = {}, changes = false, request }: {
    readonly action: string
    /** What its button says; not said, its label or its name. */
    readonly called?: string | undefined; readonly spec: ActionSpec | undefined; readonly now?: Named<Data>; readonly request: (action: string, sent?: Named<Data>) => Promise<unknown>
    /** Only what is otherwise than now is sent. */
    readonly changes?: boolean
  } = $props()
  const fields = $derived(Object.entries(spec?.with ?? {})), words = $derived(called ?? calledBy(action, spec))
  let typed = $state<Record<string, string>>({}), asked = $state(false), sure = $state(false), wrong = $state<string>()
  const go = async (): Promise<void> => {
    const says = sentFrom(spec?.with ?? {}, typed, now, changes)
    wrong = 'wrong' in says ? says.wrong : undefined
    if ('wrong' in says) return
    asked = true
    try { await request(action, fields.length === 0 ? undefined : says.sent); typed = {} } finally { asked = false }
  }
  /** Of a form with a step the browser checks nothing by itself, or it would refuse what lies between two steps: it is asked here for the rest. */
  const sends = (form: HTMLFormElement): void => {
    const held = [...form.querySelectorAll('input')].find(({ validity }) => isHeldBack(validity))
    if (held === undefined) void go(); else held.reportValidity()
  }
</script>

<!-- One field alone is sent by Enter: not where it is to ask first. One that asks has a row of its own, and its button a line below its fields: what it says
     then is longer, and nothing beside it may move it away from under the second press. -->
<form class:row={spec?.loses !== undefined} novalidate={fields.some(([, { step }]) => step !== undefined) || undefined} onsubmit={event => { event.preventDefault(); if (spec?.loses === undefined) sends(event.currentTarget) }}>
  {#each fields as [name, says] (name)}
    {@const among = amongOf(says)}{@const ends = endsBeside(says)}{@const text = typed[name] ?? written(now[name])}
    {#if isList(says)}<ListField name={calledBy(name, says)} {says} {text} types={to => { typed[name] = to }} />
    {:else}<label title={says.means}>{calledBy(name, says)}{unitBeside(says)}
      {#if among !== undefined}<select value={text} onchange={event => { typed[name] = event.currentTarget.value }}><option value=""></option>{#each among as one (one)}<option value={one}>{inChoice(says, one)}</option>{/each}</select>
      {:else if sortOf(says) === 'number'}<input type="number" step={says.step ?? 'any'} min={says.limits?.[0]} max={says.limits?.[1]} value={text} oninput={event => { typed[name] = event.currentTarget.value }} />
      {:else}<input type="text" value={text} oninput={event => { typed[name] = event.currentTarget.value }} />{/if}
      {#if ends.length > 0}<span class="ends"><span>{ends[0]}</span> <span>{ends[1]}</span></span>{/if}
    </label>{/if}
  {/each}
  {#if spec?.loses === undefined || asked}<button title={spec?.means} disabled={asked}>{words}</button>
  {:else}{#if fields.length > 0}<span class="below"></span>{/if}<button type="button" class="asks" title={spec.means} onclick={() => { if (sure) { sure = false; void go() } else sure = true }} onblur={() => { sure = false }}>{sure ? `Press again: ${words[0]!.toLowerCase()}${words.slice(1)}` : `${words} …`}</button>{/if}
  {#if sure && spec?.loses !== undefined}<p class="loses" role="status">{spec.loses}</p>{/if}
  {#if wrong !== undefined}<span class="wrong" role="alert">{wrong}</span>{/if}
</form>

<style>
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
  label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); }
  input { width: 8em; }
  .ends { display: flex; justify-content: space-between; gap: 12px; font-size: 11px; } label:has(.ends) input { width: 100%; min-width: 8em; }
  .row, .below { flex: 0 0 100%; }
  .asks { border-color: var(--wrong); white-space: normal; text-align: left; }
  .loses { flex-basis: 100%; margin: 0; font-weight: 600; overflow-wrap: anywhere; }
</style>
