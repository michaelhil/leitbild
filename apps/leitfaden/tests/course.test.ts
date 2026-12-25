import { describe, expect, test } from 'bun:test'
import { course, type Course, lengthOf, placeIn } from '../src/course.ts'
import { read } from '../src/form.ts'
import { CAB, films, piece } from './made-up.ts'

const made = read(piece(), films).piece!
const open = (guide?: string, random = () => 0.999) => { const c = course(made, random, guide); c.start(); return c }
/** Plays the film on as a page does, a quarter of a second at a time, until `seconds` have gone by or it stands still. */
const play = (c: Course, seconds: number) => { for (let k = 0; k < seconds * 4; k++) { const f = c.view().film; if (!f?.state.playing) return; c.tick(f.state.t + 0.25) } }
const texts = (c: Course) => c.view().labels.map(l => l.text)
const answer = (c: Course, text: string) => { const v = c.view(), b = [...v.buttons, ...v.labels].find(x => x.text === text); if (!b) throw new Error(`no "${text}"; there are ${[...v.buttons, ...v.labels].map(x => x.text)}`); c.press(b.answer) }

describe('a film', () => {
  test('its labels are there for as long as it is so, also after a jump', () => {
    const c = open(); expect(texts(c)).toEqual(['Skip to the quarry'])
    c.seek(12); expect(texts(c)).toEqual(['Skip to the quarry', 'Drive yourself'])
    c.seek(45); expect(texts(c)).toEqual(['How the digging is computed', 'Look at the bucket'])
    c.seek(55); expect(texts(c)).toEqual([]); expect(c.view().shows).toMatchObject([{ kind: 'picture', area: 'side' }]); expect(c.view().remarks).toEqual(['This is the plan.'])
    c.seek(5); expect(texts(c)).toEqual(['Skip to the quarry']); expect(c.view().shows).toEqual([])
  })
  test('pressing a label stops it, and closing what it showed lets it go on from there', () => {
    const c = open(); c.seek(31); answer(c, 'How the digging is computed')
    expect(c.view()).toMatchObject({ aside: true, shows: [{ area: 'side', kind: 'page' }], film: { state: { playing: false } } })
    c.close(); expect(c.view()).toMatchObject({ aside: false, shows: [], film: { state: { playing: true, t: 31 } } })
  })
  test('moved while something is open, it goes on from the new place', () => { const c = open(); c.seek(31); answer(c, 'How the digging is computed'); c.seek(40); c.close(); expect(c.view().film!.state).toMatchObject({ playing: true, t: 40 }) })
  test('an address of a product opens in a tab of its own', () => { const c = open(); c.seek(12); expect(c.view().labels[1]!.opens).toBe(CAB) })
  test('a jump goes there and plays on to the end; then the next step begins, and the last picture stays', () => {
    const c = open(); answer(c, 'Skip to the quarry'); expect(c.view().film!.state.t).toBe(30)
    play(c, 40); expect(c.view()).toMatchObject({ label: 'Who digs?', film: { state: { playing: false, t: 60 } } })
    expect(c.view().menu[0]!.ended).toBe('seen')
  })
  test('two chapters play one after the other, and the bar knows both', () => {
    const c = open('short'), f = c.view().film!.state; expect([lengthOf(f), f.t]).toEqual([30, 30])
    play(c, 21); expect(c.view().film!.state.i).toBe(1); expect(placeIn(c.view().film!.state)).toBeGreaterThan(20)
    c.seek(5); expect(c.view().film!.state).toMatchObject({ i: 0, t: 35 }); play(c, 40); expect(c.view().label).toBe('Read this')
  })
})

describe('what the first independent reader found', () => {
  const change = (f: (steps: any[]) => void) => { const p: any = piece(); f(p.arranged.guides.tour.steps); const r = read(p, films); if (!r.piece) throw new Error(r.faults.join()); const c = course(r.piece, () => 0.999); c.start(); return c }
  test('only closing a label promises that the film goes on, and then it does, even if it had been stopped before', () => {
    const c = open(); c.seek(31); c.play(false); answer(c, 'How the digging is computed'); expect(c.view()).toMatchObject({ aside: true, resumes: true }); c.close(); expect(c.view().film!.state.playing).toBe(true)
    c.to(2); answer(c, 'The quarry again'); expect(c.view()).toMatchObject({ aside: true, resumes: false })
  })
  test('playing on closes what a label showed', () => { const c = open(); c.seek(31); answer(c, 'How the digging is computed'); c.play(true); expect(c.view()).toMatchObject({ aside: false, film: { state: { playing: true, t: 31 } } }) })
  test('a step whose buttons only show something offers the way on once one was opened', () => {
    const c = change(s => { s[1] = { id: 'question', label: 'Look round', answers: [{ text: 'The plan', show: 'plan' }] } }); c.to(1); expect(c.view().goOn).toBe(false); answer(c, 'The plan'); c.close(); expect(c.view().goOn).toBe(true); c.goOn(); expect(c.view().label).toBe('What now?')
  })
  test('what is said to an answer goes along with it, and a wrong answer is not done', () => {
    const c = change(s => { s[1].answers[0].go = 'film.quarry' }); c.to(1); answer(c, 'The truck'); expect(c.view()).toMatchObject({ label: 'The film', remarks: ['It only carries.'], film: { state: { t: 30, playing: true } } }); expect(c.view().menu[1]!.ended).toBe('not done')
  })
})

describe('a question', () => {
  const asked = () => { const c = open(); c.to(1); return c }
  test('a wrong answer is said to be wrong, and one may try again', () => { const c = asked(); answer(c, 'The truck'); expect(c.view()).toMatchObject({ verdict: 'wrong', remarks: ['It only carries.'], goOn: false }) })
  test('after two wrong ones it shows the right one and offers the way on, and it counts as not done', () => {
    const c = asked(); answer(c, 'The truck'); answer(c, 'The crane'); expect(c.view().goOn).toBe(true); expect(c.view().buttons.map(b => b.state).sort()).toEqual(['right', 'wrong', 'wrong'])
    c.goOn(); expect(c.view()).toMatchObject({ label: 'What now?' }); expect(c.view().menu[1]!.ended).toBe('not done')
  })
  test('the right one is read before the way goes on', () => { const c = asked(); answer(c, 'The loader'); expect(c.view()).toMatchObject({ verdict: 'right', goOn: true, label: 'Who digs?' }); c.goOn(); expect(c.view().menu[1]!.ended).toBe('done') })
  test('its answers are mixed; those of a menu keep their order', () => {
    const c = open(undefined, () => 0); c.to(1); expect(c.view().buttons.map(b => b.text)).not.toEqual(['The truck', 'The crane', 'The loader'])
    c.to(2); expect(c.view().buttons.map(b => b.text)).toEqual(['The quarry again', 'The question again', 'The other guide', 'Finish'])
  })
})

describe('a menu', () => {
  const menu = () => { const c = open(); c.to(2); return c }
  test('a chapter seen again comes back by itself', () => { const c = menu(); answer(c, 'The quarry again'); expect(c.view().film!.state).toMatchObject({ t: 30, playing: true }); play(c, 30); expect(c.view()).toMatchObject({ label: 'What now?', aside: false, film: { state: { t: 60, playing: false } } }) })
  test('it leads to a step, a guide and the end', () => {
    const a = menu(); answer(a, 'The question again'); expect(a.view().label).toBe('Who digs?')
    const b = menu(); answer(b, 'The other guide'); expect(b.view()).toMatchObject({ guide: 'short', others: [{ guide: 'tour' }] })
    const c = menu(); answer(c, 'Finish'); expect(c.view()).toMatchObject({ ended: true, others: [{ guide: 'short', label: 'Only two chapters' }] }); c.again(); expect(c.view()).toMatchObject({ ended: false, label: 'The film' })
  })
})

test('a visitor who presses anything at all always comes to an end, and never to a screen without a way on', () => {
  for (let run = 0; run < 400; run++) {
    let seed = run * 7919 + 1; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647, c = course(made, random, run % 3 ? undefined : 'short'); c.start()
    for (let k = 0; k < 60; k++) {
      const v = c.view(); if (v.ended) break
      const ways: (() => void)[] = [...v.buttons.map(b => () => c.press(b.answer)), ...v.labels.filter(l => l.button).map(l => () => c.press(l.answer)), ...(v.goOn ? [() => c.goOn()] : []), ...(v.aside ? [() => c.close()] : []), ...(v.film?.state.playing ? [() => play(c, 1 + random() * 30)] : [])]
      if (!ways.length) throw new Error(`no way on in "${v.label}" of run ${run}`)
      if (random() < 0.1) c.seek(random() * 70); else if (random() < 0.05) c.to(Math.floor(random() * 3)); else ways[Math.floor(random() * ways.length)]!()
    }
    // Whoever only goes on comes to the end.
    for (let k = 0; k < 30 && !c.view().ended; k++) { const v = c.view(); if (v.aside) c.close(); else if (v.film?.state.playing) play(c, 90); else if (v.goOn) c.goOn(); else { const last = v.buttons.findLast(b => b.state !== 'wrong'); if (last) c.press(last.answer); else throw new Error(`stuck in "${v.label}" of run ${run}`) } }
    expect(c.view().ended).toBe(true)
  }
})
