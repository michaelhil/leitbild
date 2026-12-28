<script lang="ts">
  import type { Definition } from '@leitbild/scenario'
  import Confirm from './Confirm.svelte'
  import { type Holders, type Role, offered } from './holders.ts'

  /** The roles of the session: who holds each and who of them is not here, where that is seen; "Take" where this agent may (86) and
   *  there is room, else "full"; "Send out" where a role of this agent may let the other go (53). */
  const { roles, has, definitions, take, leave, holders, sendOut }: {
    readonly roles: readonly Role[]; readonly has: (role: string) => boolean; readonly definitions: ReadonlyMap<string, Definition>
    readonly take: (role: string) => Promise<unknown>; readonly leave: (role: string) => Promise<void>
    readonly holders?: (role: string) => Holders; readonly sendOut?: (role: string, who: string) => Promise<void>
  } = $props()
  let asked = $state(false)
  const go = async (does: Promise<unknown>): Promise<void> => { asked = true; try { await does } finally { asked = false } }
</script>

<ul>
  {#each roles as role (role.name)}
    {@const its = holders?.(role.name)}{@const offer = offered(role, its)}
    <li>
      <span><b>{role.name}</b> <span class="quiet">for {role.for}{role.most === undefined ? '' : `, ${role.most} at once`}</span>
        {#each its?.by ?? [] as who (who)}<span class="holder"><span>Held by {who}{#if its?.away.includes(who)}, <span class="quiet">not here</span>{/if}</span>
          {#if sendOut !== undefined && its?.out.includes(who)}<Confirm label="Send out" loses="{who} loses {role.name}." does={() => go(sendOut(role.name, who))} />{/if}</span>{/each}</span>
      {#if has(role.name)}<button type="button" disabled={asked} aria-label="Leave {role.name}" onclick={() => go(leave(role.name))}>Leave</button>
      {:else if offer === 'take'}<button type="button" disabled={asked} aria-label="Take {role.name}" title={definitions.get(role.of)?.means} onclick={() => go(take(role.name))}>Take</button>
      {:else if offer === 'full'}<span class="quiet">full</span>{/if}
    </li>
  {/each}
</ul>

<style>ul { display: grid; gap: 6px; list-style: none; } li { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; overflow-wrap: anywhere; } .holder { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }</style>
