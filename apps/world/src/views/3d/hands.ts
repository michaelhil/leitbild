// What the 3D view offers of what the eye goes along with beside its levers: each action that is one press and has no lever.
import { calledBy, calledNow, visualOf } from '../visuals.ts'
import { type Components, type Definitions, withInner } from '../in-hand.ts'

/** `called`: what its button says. */
export type Offer = { readonly component: string; readonly action: string; readonly called: string; readonly means: string }
/** Each action that takes nothing and has no lever, of the component the hands are on and of those in it, that may be requested from the role the hands have. */
export const offersOf = (near: string, components: Components, definitions: Definitions): readonly Offer[] => withInner(near, components).flatMap(held => {
  const definition = definitions.get(held.of ?? ''), actions = definition?.actions ?? {}
  return (held['may be requested'] ?? []).flatMap(action => {
    const spec = actions[action]
    return spec === undefined || spec.lever !== undefined || Object.keys(spec.with ?? {}).length > 0 ? []
      : [{ component: held.name, action, called: calledNow(visualOf(definition, 'text'), held, action, calledBy(action, spec)) ?? calledBy(action, spec), means: spec.means }]
  })
})
