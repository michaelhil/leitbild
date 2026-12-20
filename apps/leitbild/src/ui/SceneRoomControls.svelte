<script lang="ts">
  import type {
    ModuleCapabilityDescriptor,
    ModuleResourceDescriptor,
    WorkspaceResourceReference,
    WorkspaceRoomScope,
  } from '@leitbild/contracts'
  import { jsonRequest, request } from './api.ts'
  import { roomScopeKind } from './scene-room-scope.ts'

  interface InvocationResponse {
    readonly result: { readonly resource: WorkspaceResourceReference }
  }

  interface Props {
    readonly workspaceId: string
    readonly currentScene: ModuleResourceDescriptor
    /** The Rooms scoped to this scene. */
    readonly rooms: ReadonlyArray<ModuleResourceDescriptor>
    readonly activeRoomId: string | null
    /** The open Room, which may be scoped to the Workspace rather than to this scene. */
    readonly activeRoom: ModuleResourceDescriptor | undefined
    readonly capabilities: ReadonlyArray<ModuleCapabilityDescriptor>
    readonly onRoomSelected: (roomId: string) => void
    readonly onChanged: (roomId: string) => Promise<void>
  }

  const scopeLabels: Readonly<Record<WorkspaceRoomScope['kind'], { readonly label: string; readonly title: string }>> = {
    workspace: { label: 'Whole Workspace', title: 'Agents in this Room may use every Resource in the Workspace' },
    resource: { label: 'This scene', title: 'Agents in this Room may use only this scene' },
  }

  let { workspaceId, currentScene, rooms, activeRoomId, activeRoom, capabilities, onRoomSelected, onChanged }: Props = $props()
  let dialog = $state<HTMLDialogElement | null>(null)
  let name = $state('')
  let busy = $state(false)
  let error = $state('')

  // A Room scoped to the whole Workspace also serves this scene. It stays open
  // and listed beside the scene's own Rooms.
  const otherRoom = $derived(rooms.some(room => room.ref.id === activeRoomId) || activeRoom?.ref.id !== activeRoomId ? undefined : activeRoom)
  const choices = $derived(otherRoom === undefined ? rooms : [otherRoom, ...rooms])
  const shown = $derived(choices.find(room => room.ref.id === activeRoomId))
  const shownScope = $derived(shown === undefined ? undefined : scopeLabels[roomScopeKind(shown)])

  const openCreate = (): void => {
    name = currentScene.title.slice(0, 128)
    error = ''
    dialog?.showModal()
  }

  const submit = async (event: SubmitEvent): Promise<void> => {
    event.preventDefault()
    if (busy) return
    busy = true
    error = ''
    try {
      const capabilityId = 'agents.assistance.create'
      if (!capabilities.some(capability => capability.id === capabilityId)) throw new Error('Room controls are unavailable')
      const response = await request<InvocationResponse>(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/capabilities/${encodeURIComponent(capabilityId)}/invoke`,
        jsonRequest('POST', { input: { scope: { kind: 'resource', resource: currentScene.ref }, title: name.trim() }, actor: { kind: 'human' } }),
      )
      await onChanged(response.result.resource.id)
      dialog?.close()
    } catch (cause) {
      error = cause instanceof Error ? cause.message : String(cause)
    } finally { busy = false }
  }
</script>

<div class="scene-room-controls">
  {#if choices.length > 1}
    <select aria-label="Scene Assistant room" value={activeRoomId ?? ''} onchange={event => onRoomSelected(event.currentTarget.value)}>
      {#each choices as room (room.ref.id)}<option value={room.ref.id}>{room.title}</option>{/each}
    </select>
  {/if}
  {#if shown && shownScope}
    <span class="room-scope" title={`${shown.title}: ${shownScope.title}`}>{shownScope.label}</span>
  {/if}
  <button type="button" class="icon-control" title="Create another scene Assistant Room" aria-label="Create another scene Assistant Room" onclick={openCreate}>+</button>
</div>

<dialog class="scene-room-dialog" bind:this={dialog}>
  <form onsubmit={submit}>
    <header><div><span>Scene Assistant</span><h2>Create a Room</h2></div><button type="button" aria-label="Close" onclick={() => dialog?.close()}>×</button></header>
    <label>Room name<input bind:value={name} required maxlength="128" /></label>
    <p class="scope-note">This scene is open to the Room's Agents.</p>
    {#if error}<p class="assistant-error" role="alert">{error}</p>{/if}
    <footer><button type="button" onclick={() => dialog?.close()}>Cancel</button><button class="primary" type="submit" disabled={busy || name.trim().length === 0}>{busy ? 'Saving…' : 'Create Room'}</button></footer>
  </form>
</dialog>
