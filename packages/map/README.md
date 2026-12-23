# The shared map

Leitbild's map without anything on it: MapLibre, its one worker, its size, its zoom buttons. World draws its scenes on
it (`apps/world/src/ui/map-runtime`), Synergon's Norway page lets a visitor pick a place on it.

```ts
import { createBaseMap } from '@shared/map'
const { map, destroy } = createBaseMap({ element, styleUrl: 'https://leitbild.app/map/style.json', workerUrl, center: [10.75, 59.91], zoom: 11 })
```

- **What it shows** is the style at `styleUrl`; the tiles and fonts are read from the site the style lies on. World
  makes the style and serves it with the tiles (`apps/world/src/map`), so every map looks the same without a copy.
- **How it behaves** is MapLibre's own options, passed as they are, and `flat` (north up, seen from straight above).
- **What a page adds** (layers, markers, clicks) it adds to `map`, after `style.load`.
- **The worker** is a file the page serves beside its script; `@shared/map/files` names it for a build that has no way
  of its own. `@shared/map/sheet` is MapLibre's style sheet as a text.

A change here shows in both apps: both short checks (`AGENTS.md`).
