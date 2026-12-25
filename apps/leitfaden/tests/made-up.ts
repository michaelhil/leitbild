// A made-up film and piece for the tests: no real film, no real place.
import type { Film } from '../src/film.ts'
export const film: Film = {
  format: 'film/1', name: 'made-up', title: 'A made-up film', language: 'en', seconds: 60, size: [1920, 1080], captionsInPicture: true,
  chapters: [{ id: 'opening', label: 'What is new', at: 0 }, { id: 'road', label: 'On the road', at: 10 }, { id: 'quarry', label: 'In the quarry', at: 30 }, { id: 'end', label: 'In short', at: 50 }],
  moments: { 'road/turn': 18, 'quarry/dig': 32, 'quarry/off': 44 },
  lines: [{ at: 1, to: 3, say: 'Here is what is new.' }, { at: 31, to: 34, say: 'The loader digs.' }],
  file: 'film.mp4', bytes: 1000, sha256: 'a'.repeat(64), words: 'words.vtt', still: 'still.jpg',
}
export const films = { 'made-up': film }
export const WIKI = 'https://synergon.mightwork.ai/wiki/77-wheel-loader/driving-and-lessons.html'
export const CAB = 'https://leitbild.ai/?scene=somewhere&surface=drive:train-1'
export const piece = () => ({
  arranged: {
    format: 'scenario/1', label: 'Drive anywhere',
    parts: { film: { is: 'film', set: { film: 'made-up' } }, plan: { is: 'picture', set: { picture: 'plan.png', label: 'The plan of the quarry' } } },
    guides: {
      tour: {
        label: 'The tour', when: 'start', layout: ['menu main main side', 'menu card card card'], steps: [
          { label: 'The film', show: 'film', answers: [
            { text: 'How the digging is computed', when: { film: 'quarry' }, at: [0.4, 0.4], show: { side: WIKI } },
            { text: 'Skip to the quarry', when: { film: 'opening to quarry' }, go: 'film.quarry' },
            { text: 'Drive yourself', when: { film: 'road' }, show: CAB },
            { when: { film: 'quarry/off' }, at: [0.5, 0.2], say: 'Look at the bucket' },
            { when: { film: 'end' }, show: { side: 'plan' }, say: 'This is the plan.' },
          ] },
          { id: 'question', label: 'Who digs?', answers: [{ text: 'The truck', say: 'It only carries.' }, { text: 'The crane' }, { text: 'The loader', right: true, say: 'And the truck waits.' }] },
          { label: 'What now?', answers: [{ text: 'The quarry again', show: 'film.quarry' }, { text: 'The question again', go: 'question' }, { text: 'The other guide', go: 'short' }, { text: 'Finish', go: 'end' }] },
        ],
      },
      short: { label: 'Only two chapters', steps: [{ label: 'Two chapters', show: ['film.quarry', 'film.opening'] }, { label: 'Read this', say: 'A **last** word.' }] },
    },
  },
  told: { notes: { brief: 'For the tests.', history: 'Made up.', open: 'Nothing.' } },
})
