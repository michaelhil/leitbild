// Whoever writes definitions holds their units to the table of units: to a session a unit is a text.

import type { Definition, Named, Spec } from '@leitbild/scenario'

/** Every unit in a definition that the table does not have, with its place. */
export const unitFaults = (table: Named<unknown>, said: Definition): { readonly in: string; readonly why: string }[] => {
  const specs: [string, Spec | undefined][] = [
    ...(['properties', 'parameters', 'variables'] as const).flatMap(list => Object.entries(said[list] ?? {}).map(([name, spec]): [string, Spec] => [`${list}.${name}`, spec])),
    ...Object.entries(said.actions ?? {}).flatMap(([name, action]): [string, Spec | undefined][] =>
      [...Object.entries(action.with ?? {}).map(([sent, spec]): [string, Spec] => [`actions.${name}.with.${sent}`, spec]), [`actions.${name}.tells`, action.tells]]),
  ]
  return specs.flatMap(([place, spec]) => (spec?.unit === undefined || Object.hasOwn(table, spec.unit) ? [] : [{ in: `${place}.unit`, why: `"${spec.unit}" is not in the table of units` }]))
}
