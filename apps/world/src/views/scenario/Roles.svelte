<script lang="ts">
  import type { Definition } from '@leitbild/scenario'
  import Confirm from './Confirm.svelte'
  import type { Holders } from './holders.ts'

  /** The roles of the session: who holds each, where that is seen; "Take" where the server says that this agent may (86) and there is
   *  room; "Send out" where a role of this agent may let the other go (53). */
  type Role = { readonly name: string; readonly of: string; readonly for: string; readonly most: number | undefined; readonly may: boolean }
  const { roles, has, definitions, take, leave, holders, sendOut }: {
    readonly roles: readonly Role[]; readonly has: (role: string) => boolean; readonly definitions: ReadonlyMap<string, Definition>
    readonly take: (role: string) => Promise<void>; readonly leave: (role: string) => Promise<void>
    readonly holders?: (role: string) => Holders; readonly sendOut?: (role: string, who: string) => Promise<void>
  } = $props()
  let asked = $state(false)
  const go = async (does: Promise<void>): Promise<void> => { asked = true; try { await does } finally { asked = false } }
</script>

<ul>
  {#each roles as role (role.name)}
    {@const its = holders?.(role.name)}
    <li>
      <span><b>{role.name}</b> <span class="quiet">for {role.for}{role.most === undefined ? '' : `, ${role.most} at once`}</span>
        {#each its?.by ?? [] as who (who)}<span class="holder"><span>Held by {who}</span>
          {#if sendOut !== undefined && its?.out.includes(who)}<Confirm label="Send out" loses="{who} loses {role.name}." does={() => go(sendOut(role.name, who))} />{/if}</span>{/each}</span>
      {#if has(role.name)}<button type="button" disabled={asked} aria-label="Leave {role.name}" onclick={() => go(leave(role.name))}>Leave</button>
      {:else if role.may && its?.full !== true}<button type="button" disabled={asked} aria-label="Take {role.name}" title={definitions.get(role.of)?.means} onclick={() => go(take(role.name))}>Take</button>{/if}
    </li>
  {/each}
</ul>

<style>ul { display: grid; gap: 6px; list-style: none; } li { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; overflow-wrap: anywhere; } .holder { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }</style>
