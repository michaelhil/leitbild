<script lang="ts">
  import { type ActionSpec, type Data, type Named, sortOf } from '@leitbild/scenario'
  import { amongOf, isList, sentFrom, written } from './changes.ts'
  import ListField from './ListField.svelte'

  /** One action as a definition says it: a button, and a field for each data sent with it. One that says what is lost by it asks once before it is requested: its button
   *  stays where it is and takes a second press, so that a trip in a hurry is two presses in one place. `now`: what a field begins with. */
  const { action, called, spec, now = {}, changes = false, request }: {
    readonly action: string
    /** What its button says; not said, its name. */
    readonly called?: string; readonly spec: ActionSpec | undefined; readonly now?: Named<Data>; readonly request: (action: string, sent?: Named<Data>) => Promise<unknown>
    /** Only what is otherwise than now is sent. */
    readonly changes?: boolean
  } = $props()
  const fields = $derived(Object.entries(spec?.with ?? {}))
  let typed = $state<Record<string, string>>({}), asked = $state(false), sure = $state(false), wrong = $state<string>()
  const go = async (): Promise<void> => {
    const says = sentFrom(spec?.with ?? {}, typed, now, changes)
    wrong = 'wrong' in says ? says.wrong : undefined
    if ('wrong' in says) return
    asked = true
    try { await request(action, fields.length === 0 ? undefined : says.sent); typed = {} } finally { asked = false }
  }
</script>

<!-- One field alone is sent by Enter: not where it is to ask first. One that asks has a row of its own, and its button a line below its fields: what it says
     then is longer, and nothing beside it may move it away from under the second press. -->
<form class:row={spec?.loses !== undefined} onsubmit={event => { event.preventDefault(); if (spec?.loses === undefined) void go() }}>
  {#each fields as [name, says] (name)}
    {@const among = amongOf(says)}{@const text = typed[name] ?? written(now[name])}
    {#if isList(says)}<ListField {name} {says} {text} types={to => { typed[name] = to }} />
    {:else}<label title={says.means}>{name}{says.unit === undefined ? '' : `, ${says.unit}`}
      {#if among !== undefined}<select value={text} onchange={event => { typed[name] = event.currentTarget.value }}><option value=""></option>{#each among as one (one)}<option>{one}</option>{/each}</select>
      {:else if sortOf(says) === 'number'}<input type="number" step="any" min={says.limits?.[0]} max={says.limits?.[1]} value={text} oninput={event => { typed[name] = event.currentTarget.value }} />
      {:else}<input type="text" value={text} oninput={event => { typed[name] = event.currentTarget.value }} />{/if}
    </label>{/if}
  {/each}
  {#if spec?.loses === undefined || asked}<button title={spec?.means} disabled={asked}>{called ?? action}</button>
  {:else}{@const says = called ?? action}{#if fields.length > 0}<span class="below"></span>{/if}<button type="button" class="asks" title={spec.means} onclick={() => { if (sure) { sure = false; void go() } else sure = true }} onblur={() => { sure = false }}>{sure ? `Press again: ${says[0]!.toLowerCase()}${says.slice(1)}` : `${says} …`}</button>{/if}
  {#if sure && spec?.loses !== undefined}<p class="loses" role="status">{spec.loses}</p>{/if}
  {#if wrong !== undefined}<span class="wrong" role="alert">{wrong}</span>{/if}
</form>

<style>
  form { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
  label { display: grid; gap: 2px; font-size: 12px; color: var(--quiet); }
  input { width: 8em; }
  .row, .below { flex: 0 0 100%; }
  .asks { border-color: var(--wrong); white-space: normal; text-align: left; }
  .loses { flex-basis: 100%; margin: 0; font-weight: 600; overflow-wrap: anywhere; }
</style>
