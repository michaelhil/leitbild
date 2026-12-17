// What the situation monitor answers about a scene (packages/components, Plugin): the words of its feeds and watched
// areas, read from their schemas; nothing is written down twice.
import type { Offered, Plugin } from '@shared/components'
import { wordsOf } from '../../core/scenes/words.ts'
import { situationSourceSchema, watchedAreaSchema } from './model.ts'

/** The roles of its things. */
export const FEED = 'feed', WATCHED = 'watched-area'

/** A thing's name and label are the form's own. */
const FORM = ['id', 'name']
const feedWords: Readonly<Record<string, Offered>> = wordsOf(situationSourceSchema, FORM)
const areaWords: Readonly<Record<string, Offered>> = wordsOf(watchedAreaSchema, FORM)

/** The situation monitor's answers (WorldPack.answers). */
export const situationMonitorAnswers: Omit<Plugin, 'id' | 'plays'> = {
  words: (_, roles) => roles.includes(FEED) ? feedWords : roles.includes(WATCHED) ? areaWords : undefined,
}
