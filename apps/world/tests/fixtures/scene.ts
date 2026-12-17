import { SCENE, written, type Scene } from '@shared/components'
import type { Texts } from '../../src/core/scenes/form.ts'
import type { StoredScene } from '../../src/core/scenes/stored.ts'

/**
 * A scene as a test writes it, as a Workspace stores it: what the test says of it, and, where it does not care, a label,
 * a beginning and a first look at the map. A changed one is a copy with other words; it needs no helper.
 */
export const sceneOf = ({ conditions, ...arranged }: Pick<Scene, 'id' | 'parts'> & Partial<Scene>, texts: Texts = {}): StoredScene => written({
  format: SCENE, label: arranged.id, conditions: { date: '2026-01-01T08:00:00.000Z', ...conditions }, opens: { lon: 10.75, lat: 59.93, zoom: 12 }, ...arranged,
}, texts)
