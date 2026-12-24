<script lang="ts">
  import { House, Moon, RotateCcw, Sun } from 'lucide-svelte'
  import type { ThemeMode } from './theme.ts'
  import IconButton from './components/IconButton.svelte'
  import InlineConfirmation from './components/InlineConfirmation.svelte'
  import ModalShell from './components/ModalShell.svelte'

  interface Props {
    readonly theme: ThemeMode
    readonly close: () => void
    readonly goToStartPage: () => void
    readonly toggleTheme: () => void
    /** Null where this screen may not reset: a role scene screen without a controller role. */
    readonly resetScene: (() => Promise<void>) | null
  }

  let {
    theme,
    close,
    goToStartPage,
    toggleTheme,
    resetScene,
  }: Props = $props()

  // Resetting replaces the scene's current state, so it asks first. While it
  // asks, Esc cancels the question instead of closing Settings.
  let resetRequested = $state(false)
  let resetToggle = $state<HTMLElement | null>(null)

  const confirmReset = (): void => {
    resetRequested = false
    if (resetScene) void resetScene()
  }
</script>

<ModalShell title="Settings" {close} closeOnEscape={!resetRequested} size="small">
  <div class="settings-stack">
    <section class="settings-row">
      <div>
        <strong>Theme</strong>
        <span>Switch map and interface theme.</span>
      </div>
      <IconButton
        label="Toggle light and dark mode"
        title="Toggle light and dark mode"
        icon={theme === 'dark' ? Sun : Moon}
        pressed={theme === 'dark'}
        variant="ghost"
        onClick={toggleTheme}
      />
    </section>

    <section class="settings-row">
      <div>
        <strong>Start page</strong>
        <span>Return to the Workspace catalog.</span>
      </div>
      <IconButton
        label="Go to start page"
        title="Go to start page"
        icon={House}
        variant="ghost"
        onClick={goToStartPage}
      />
    </section>

    {#if resetScene}
    <section class="settings-row">
      <div>
        <strong>Reset</strong>
        <span>Recreate the current scene from its definition.</span>
      </div>
      <span class="reset-toggle" bind:this={resetToggle}>
        <IconButton
          label="Reset scene"
          title="Reset scene"
          icon={RotateCcw}
          variant="ghost"
          onClick={() => { resetRequested = !resetRequested }}
        />
      </span>
    </section>
    {#if resetRequested}
      <InlineConfirmation
        question="Begin this scene again from its start? Everything that has happened in it so far is deleted."
        confirmLabel="Reset"
        opener={resetToggle}
        confirm={confirmReset}
        cancel={() => { resetRequested = false }}
      />
    {/if}
    {/if}
  </div>
</ModalShell>

<style>
  .reset-toggle {
    display: inline-flex;
  }
</style>
