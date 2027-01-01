// Looking elsewhere than straight ahead while the view goes along with something.
import { expect, test } from 'bun:test'
import { metresFrom } from '../boxes.ts'
import { AHEAD, type Look, lookBy, lookOn, lookingFrom } from '../looking.ts'
import { EYE, type Eye } from '../visual.ts'

const place = { lon: 10.6, lat: 59.4, turn: 0 }, seat: Eye = { back: -2, up: 2, ahead: 20, seated: true }, still = { ahead: 0, aside: 0, up: 0, turn: 0, tilt: 0, near: 0, lean: 0, faster: false }
const seen = (eye: Eye, look: Look) => { const { from, up, to } = lookingFrom(place, eye, look); return { from: metresFrom(place, from).map(x => Math.round(x) + 0), up: Math.round(up), to: metresFrom(place, to).map(x => Math.round(x) + 0) } }

test('straight ahead is where its visual says, and a hair beside it is as near as that', () => {
  for (const eye of [EYE, seat, { ...EYE, turned: true as const }]) expect(seen(eye, { ...AHEAD, turn: 1e-9 })).toEqual(seen(eye, AHEAD))
  expect(seen(EYE, AHEAD)).toEqual({ from: [0, -14], up: 6, to: [0, 12] })
})
test('from outside it goes round it, higher up where it looks down, and nearer; in a seat the eye stays and the head turns', () => {
  // To the left: the eye goes round to the right, and looks to the west.
  expect(seen(EYE, { ...AHEAD, turn: 90 })).toEqual({ from: [14, 0], up: 6, to: [-12, 0] })
  expect(lookingFrom(place, EYE, { ...AHEAD, tilt: -30 }).up).toBeGreaterThan(11); expect(metresFrom(place, lookingFrom(place, EYE, { ...AHEAD, tilt: -60 }).to)[1]).toBeLessThan(3); expect(seen(EYE, { ...AHEAD, near: 2 })).toEqual({ from: [0, -7], up: 3, to: [0, 6] })
  const head = seen(seat, { ...AHEAD, turn: 90 }); expect(head.from).toEqual([0, 2]); expect(head.to[0]).toBeLessThan(-10)
})
test('held past its end it stops, and comes back at once; a drag to the right looks to the right, and down it looks down', () => {
  const far = lookOn(AHEAD, { ...still, tilt: 1 }, 60, EYE), back = lookOn(far, { ...still, tilt: -1 }, 0.1, EYE)
  expect(back.tilt).toBeLessThan(far.tilt); expect(lookingFrom(place, EYE, far).up).toBeGreaterThan(1)
  expect(lookOn(AHEAD, { ...still, near: 1, faster: true }, 60, EYE).near).toBeLessThan(10)
  const dragged = lookBy(AHEAD, { right: 10, down: 10 }, EYE); expect([dragged.turn < 0, dragged.tilt < 0]).toEqual([true, true])
})
