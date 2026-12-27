// Code of the page, found by the name of its file (110): the panels and drawings that engines bring, and the page's own. No list says
// which there are, and nothing here knows an engine.
import type { Visual } from '@leitbild/scenario'
import type { Component } from 'svelte'
import type { DrawingCode, DrawingOfAll } from '../drawing.ts'
import type { PanelGiven } from '../panel.ts'

const byName = <T>(files: Record<string, T>): ReadonlyMap<string, T> => new Map(Object.entries(files).map(([file, code]) => [file.replace(/^.*\/|\.\w+$/g, ''), code]))
/** A panel is loaded when it is first shown. */
const panels = byName(import.meta.glob<Component<PanelGiven>>(['./panels/*.svelte', '../../engines/*/panels/*.svelte'], { import: 'default' }))
const drawings = byName(import.meta.glob<{ readonly draw?: DrawingCode; readonly drawAll?: DrawingOfAll }>(['./drawings/*.ts', '../../engines/*/drawings/*.ts'], { eager: true }))

/** The panel a visual names. Undefined: the page has not got it, and shows what the component means. */
export const panelOf = (visual: Visual): (() => Promise<Component<PanelGiven>>) | undefined => panels.get(String(visual.code ?? 'plain'))
export const drawingOf = (visual: Visual): DrawingCode | undefined => drawings.get(String(visual.code ?? 'mark'))?.draw
/** The drawing of all components together that a visual names. */
export const drawingOfAll = (visual: Visual): DrawingOfAll | undefined => drawings.get(String(visual.code))?.drawAll
