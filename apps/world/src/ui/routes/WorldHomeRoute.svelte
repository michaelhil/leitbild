<script lang="ts">
  import { parseControlSurfaceRoute } from '../scene-route.ts'
  const route = parseControlSurfaceRoute(location.pathname)
  if (route.mode !== 'workspace-home') throw new Error('World Workspace route expected')
</script>

<main class="scene-page">
  <section class="scene-panel empty-world">
    <h1>World</h1>
    <p>Choose a scene or existing scene from the Workspace home.</p>
    <a class="command-button" target="_top" href={`/workspaces/${encodeURIComponent(route.workspaceId)}`}>Workspace home</a>
  </section>
</main>
