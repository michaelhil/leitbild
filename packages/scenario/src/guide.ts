// What an AI agent is given of the model before it looks and requests: the text of guide.md. From a path of its own,
// `@leitbild/scenario/guide`, since a page has no use for it.
/// <reference path="./md.d.ts" />
import text from '../guide.md' with { type: 'text' }

export const guide: string = text
