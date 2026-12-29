// The pictures of the scenarios: each was taken from our own page of a session of it, and has the name of the scenario. One that has none
// shows none. The build puts what they hold in their names, so that a browser fetches each once.
const files = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' })
export const pictureOf = (scenario: string): string | undefined => { const name = `./pictures/${scenario}.webp`; return Object.hasOwn(files, name) ? files[name] : undefined }
