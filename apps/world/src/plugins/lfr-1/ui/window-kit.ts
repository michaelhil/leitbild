// The one file of LFR-01's page side that reaches into the process-plant plugin (plant-kit.ts is the server's): the
// operations log of the display window's head, which LFR-01 opens with lines of its own.
export { default as OperationsLogDialog } from '../../process-plant/ui/displays/window/OperationsLogDialog.svelte'
export type { LogRow } from '../../process-plant/ui/displays/window/window-operations.ts'
