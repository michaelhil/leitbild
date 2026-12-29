<script lang="ts">
  import { timeInWords } from '@leitbild/scenario'
  import { type StepSeen, areNumbered } from './steps.ts'

  /** All steps of a procedure, to read ahead or back: opening one changes nothing. The step it is in is marked. */
  const { steps, time, date }: { readonly steps: readonly StepSeen[]; readonly time: number; readonly date: string | undefined } = $props()
  let open = $state.raw<ReadonlySet<string>>(new Set())
  const turn = (name: string, is: boolean): void => { const next = new Set(open); if (is) next.add(name); else next.delete(name); open = next }
</script>

<ol>
  {#each steps as step (step.name)}
    <li class={step.is} aria-current={step.is === 'now' ? 'step' : undefined}><details ontoggle={event => turn(step.name, event.currentTarget.open)}>
      <summary>{step.n}. {step.label} {#if step.is === 'now'}<b>now</b>{:else if step.at !== undefined}<span class="quiet">over at {timeInWords(step.at, date, time)}</span>{/if}</summary>
      {#if open.has(step.name)}
        {#each step.cautions as caution (caution)}<p class="caution">{caution}</p>{/each}
        {#if step.does.length > 0}<ul>{#each step.does as line, i (i)}<li>{line}</li>{/each}</ul>{/if}
        {#if step.otherwise.length > 0}<h4>If something is not so</h4><ul class:numbered={areNumbered(step.otherwise)}>{#each step.otherwise as line, i (i)}<li>{line}</li>{/each}</ul>{/if}
        <h4>How it goes on</h4><ul>{#each step.ways as way (way.name)}<li>{way.label === '' ? '' : `${way.label}: `}{way.leads}</li>{/each}</ul>
      {/if}
    </details></li>
  {/each}
</ol>

<style>
  ol { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; } ol > li { padding-left: 8px; border-left: 3px solid transparent; overflow-wrap: anywhere; } .now { border-left-color: currentColor; }
  ul { margin: 0; padding-left: 20px; } .numbered { list-style: none; padding-left: 0; } p { margin: 0; } h4 { font-size: 13px; margin: 6px 0 0; } .caution { font-weight: 700; }
</style>
