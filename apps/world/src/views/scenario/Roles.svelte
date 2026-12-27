<script lang="ts">
  import type { Definition } from '@leitbild/scenario'

  /** The roles of the session: "Take" stands only where the server says that this agent may (86). Whether one is full, the answer says. */
  type Role = { readonly name: string; readonly of: string; readonly for: string; readonly most: number | undefined; readonly may: boolean }
  const { roles, has, definitions, take, leave }: {
    readonly roles: readonly Role[]; readonly has: (role: string) => boolean; readonly definitions: ReadonlyMap<string, Definition>
    readonly take: (role: string) => Promise<void>; readonly leave: (role: string) => Promise<void>
  } = $props()
  let asked = $state(false)
  const go = async (does: Promise<void>): Promise<void> => { asked = true; try { await does } finally { asked = false } }
</script>

<ul>
  {#each roles as role (role.name)}
    <li>
      <span><b>{role.name}</b> <span class="quiet">for {role.for}{role.most === undefined ? '' : `, ${role.most} at once`}</span></span>
      {#if has(role.name)}<button type="button" disabled={asked} aria-label="Leave {role.name}" onclick={() => go(leave(role.name))}>Leave</button>
      {:else if role.may}<button type="button" disabled={asked} aria-label="Take {role.name}" title={definitions.get(role.of)?.means} onclick={() => go(take(role.name))}>Take</button>{/if}
    </li>
  {/each}
</ul>

<style>ul { display: grid; gap: 6px; list-style: none; } li { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; overflow-wrap: anywhere; }</style>
