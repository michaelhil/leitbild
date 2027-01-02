// What a map hears of a press by the mouse's four choices. That the map itself then turns is looked at in the browser.
import { expect, test } from 'bun:test'
import { type Mouse, OUR_MOUSE } from '@leitbild/view'
import { heardAs } from '../mouse-on-map.ts'

const at = { button: 0, buttons: 1, clientX: 110, clientY: 120 }, left = { button: 0, clientX: 100, clientY: 100 }, right = { ...left, button: 2 }
test('the left button turns the map where somebody chose so, and the right one then moves it', () => {
  const turns: Mouse = { ...OUR_MOUSE, left: 'turns', flips: true, speed: 2 }
  expect(heardAs(at, left, turns)).toEqual({ button: 2, buttons: 2, clientX: 120, clientY: 60 })
  expect(heardAs({ ...at, button: 2, buttons: 2 }, right, turns)).toEqual({ button: 0, buttons: 1, clientX: 110, clientY: 120 })
})
test('only what turns goes faster or the other way round: what is moved stays under the hand', () => {
  const faster: Mouse = { ...OUR_MOUSE, flips: true, speed: 0.5 }
  expect(heardAs(at, left, faster)).toEqual(at)
  expect(heardAs({ ...at, button: 2, buttons: 2 }, right, faster)).toEqual({ button: 2, buttons: 2, clientX: 105, clientY: 90 })
  expect(heardAs(at, left, OUR_MOUSE)).toEqual(at)
})
