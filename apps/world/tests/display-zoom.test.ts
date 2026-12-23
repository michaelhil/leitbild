import { describe, expect, test } from 'bun:test'
import {
  answerZoomStore,
  awaitsFirstFit,
  createDisplayZoomStore,
  displayFrameGeometry,
  displayZoomFromSlider,
  displayZoomPercent,
  FIT_MIN_ZOOM,
  fitDisplayZoom,
  fittedDisplayZoom,
  initialDisplayZoom,
  minimumDisplayZoom,
  overviewZoomKey,
  overviewZoomStore,
  presentedFrameGeometry,
  reduceDisplayZoom,
  sliderPercentForZoom,
  steppedDisplayZoom,
  storedDisplayZoom,
  type DisplayZoomContext,
  type DisplayZoomState,
} from '../src/ui/process-display/display-zoom.ts'

const createMemoryStorage = () => {
  const values = new Map<string, string>()
  return {
    values,
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      values.set(key, value)
    },
  }
}

const body = { width: 1000, height: 600 }

const manualAt = (zoom: number): DisplayZoomState => ({ zoom, fit: false, auto: false, corrections: 0 })

const advice = (overrides: Partial<DisplayZoomContext> = {}): DisplayZoomContext => ({
  kind: 'advice',
  body,
  extent: null,
  envelopeHeight: 800,
  ...overrides,
})

const generated = (overrides: Partial<DisplayZoomContext> = {}): DisplayZoomContext => ({
  kind: 'generated',
  body,
  extent: null,
  envelopeHeight: 0,
  ...overrides,
})

describe('display zoom steps', () => {
  test('− and + walk the ladder and stop at 50 % and 200 %', () => {
    expect(steppedDisplayZoom(1, 'in')).toBe(1.1)
    expect(steppedDisplayZoom(1, 'out')).toBe(0.9)
    expect(steppedDisplayZoom(0.67, 'out')).toBe(0.5)
    expect(steppedDisplayZoom(0.5, 'out')).toBe(0.5)
    expect(steppedDisplayZoom(2, 'in')).toBe(2)
  })

  test('a zoom between steps snaps to the next step in the direction asked', () => {
    expect(steppedDisplayZoom(0.8, 'in')).toBe(0.9)
    expect(steppedDisplayZoom(0.8, 'out')).toBe(0.75)
    expect(steppedDisplayZoom(2 / 3, 'in')).toBe(0.75)
  })

  test('the slider shows the zoom the readout shows, in whole percent within 50-200 %', () => {
    expect(displayZoomFromSlider(87)).toBe(0.87)
    expect(displayZoomFromSlider(20)).toBe(0.5)
    expect(displayZoomFromSlider(260)).toBe(2)
    // One zoom feeds both: every ladder step and every fitted zoom reads the same on the slider and the readout.
    for (const zoom of [0.5, 0.67, 0.75, FIT_MIN_ZOOM, 0.952, 1, 1.183, 2]) expect(sliderPercentForZoom(zoom)).toBe(displayZoomPercent(zoom))
  })
})

describe('display frame geometry', () => {
  test('a generated display gets the whole body at its zoom', () => {
    expect(displayFrameGeometry({ kind: 'generated', zoom: 0.5, body, extent: null, envelopeHeight: 0 })).toEqual({
      frameWidth: 2000,
      frameHeight: 1200,
      boxWidth: 1000,
      boxHeight: 600,
      bodyScrolls: false,
    })
  })

  test('advice keeps its height, stretches to the body and never gets narrower than its content', () => {
    const extent = { kind: 'advice' as const, minWidth: 900, width: 900, height: 700 }
    expect(displayFrameGeometry({ kind: 'advice', zoom: 2, body, extent, envelopeHeight: 800 })).toEqual({
      frameWidth: 900,
      frameHeight: 700,
      boxWidth: 1800,
      boxHeight: 1400,
      bodyScrolls: true,
    })
    expect(displayFrameGeometry({ kind: 'advice', zoom: 0.5, body, extent: null, envelopeHeight: 800 })).toMatchObject({
      frameWidth: 2000,
      frameHeight: 800,
      boxWidth: 1000,
      boxHeight: 400,
    })
  })

  test('a hidden frame keeps the size it was hidden at and takes the window\'s once shown again', () => {
    const at = (width: number, zoom: number) => displayFrameGeometry({ kind: 'generated', zoom, body: { width, height: 600 }, extent: null, envelopeHeight: 0 })
    let presented = presentedFrameGeometry(null, at(1000, 1), true)
    expect(presented).toEqual(at(1000, 1))
    // Hidden, the window is resized (and its zoom refitted) many times: the frame is not drawn for any of it.
    for (const width of [1010, 1100, 1300]) {
      presented = presentedFrameGeometry(presented, at(width, 0.8), false)
      expect(presented).toEqual(at(1000, 1))
    }
    // Shown again, one resize to the window's current geometry.
    presented = presentedFrameGeometry(presented, at(1300, 0.8), true)
    expect(presented).toEqual(at(1300, 0.8))
  })
})

describe('display fit', () => {
  test('explicit complete-canvas Fit contains every edge at normal and small floating window sizes, without changing opening defaults', () => {
    const extent = { kind: 'advice' as const, minWidth: 1880, width: 1880, height: 1008, fit: 'complete' as const }
    for (const body of [{ width: 1256, height: 612 }, { width: 1896, height: 972 }, { width: 420, height: 260 }]) {
      const context = advice({ body, extent })
      expect(initialDisplayZoom(context, null).zoom).toBe(Math.round(Math.max(FIT_MIN_ZOOM, Math.min(1, fitDisplayZoom(context, 1))) * 1000) / 1000)
      const state = reduceDisplayZoom(initialDisplayZoom(context, null), { type: 'toggle-fit' }, context)
      const frame = displayFrameGeometry({ ...context, body, zoom: state.zoom })
      expect(state.fit).toBe(true)
      expect(frame.boxWidth).toBeLessThanOrEqual(body.width + 1e-9)
      expect(frame.boxHeight).toBeLessThanOrEqual(body.height + 1e-9)
      expect(state.zoom).toBe(Math.min(body.width / extent.width, body.height / extent.height))
    }
  })

  test('Fit remains selected and follows occupied-bound changes without an epsilon hiding small overflow', () => {
    const wide = { width: 2000, height: 600 }
    const first = advice({ body: wide, extent: { kind: 'advice', minWidth: 1800, width: 1800, height: 960, fit: 'complete' } })
    let state = reduceDisplayZoom(manualAt(1), { type: 'toggle-fit' }, first)
    const expanded = advice({ body: wide, extent: { kind: 'advice', minWidth: 1880, width: 1880, height: 1008, fit: 'complete' } })
    state = reduceDisplayZoom(state, { type: 'extent' }, expanded)
    const pixel = advice({ body: wide, extent: { ...expanded.extent!, height: 1009 } })
    state = reduceDisplayZoom(state, { type: 'extent' }, pixel)
    expect(state.fit).toBe(true)
    expect(state.zoom).toBe(600 / 1009)
    const resized = { ...pixel, body: { width: 400, height: 250 } }
    state = reduceDisplayZoom(state, { type: 'body' }, resized)
    expect(state.fit).toBe(true)
    expect(state.zoom).toBe(400 / 1880)
  })

  test('below-50 controls, gestures, back and storage preserve an explicit operator zoom across resizing', () => {
    const small = advice({ body: { width: 420, height: 260 }, extent: { kind: 'advice', minWidth: 1880, width: 1880, height: 1008, fit: 'complete' } })
    const fitted = reduceDisplayZoom(manualAt(1), { type: 'toggle-fit' }, small)
    const minimum = minimumDisplayZoom(small)
    expect(minimum).toBe(420 / 1880)
    expect(sliderPercentForZoom(fitted.zoom, minimum)).toBe(displayZoomPercent(fitted.zoom))
    expect(reduceDisplayZoom(fitted, { type: 'scale', factor: 1.1 }, small).zoom).toBeCloseTo(fitted.zoom * 1.1, 3)
    expect(reduceDisplayZoom(manualAt(0.5), { type: 'step', step: 'out' }, small).zoom).toBe(minimum)
    const manual = reduceDisplayZoom(fitted, { type: 'set', zoom: displayZoomFromSlider(30, minimum) }, small)
    const large = { ...small, body: { width: 1896, height: 972 } }
    expect(reduceDisplayZoom(manual, { type: 'body' }, large).zoom).toBe(0.3)
    expect(minimumDisplayZoom(large, manual.zoom)).toBe(0.3)
    expect(sliderPercentForZoom(manual.zoom, minimumDisplayZoom(large, manual.zoom))).toBe(30)
    const store = createDisplayZoomStore({ storageKey: 'canvas', limit: 10, storage: createMemoryStorage() })
    store.write('canvas', storedDisplayZoom(manual)!)
    const pending = initialDisplayZoom(advice(), store.read('canvas'))
    expect(pending.zoom).toBe(0.3)
    expect(reduceDisplayZoom(pending, { type: 'extent' }, large).zoom).toBe(0.3)
    // An ordinary advice/network view still normalises this outside its range.
    expect(reduceDisplayZoom(pending, { type: 'extent' }, advice({ extent: { kind: 'advice', minWidth: 600, width: 900, height: 700 } })).zoom).toBe(0.5)
  })

  test('tiny measured fits stay positive and invalid manual scales never enter the frame state', () => {
    const huge = advice({ body: { width: 20, height: 10 }, extent: { kind: 'advice', minWidth: 1e6, width: 1e6, height: 1e6, fit: 'complete' } })
    const fit = fitDisplayZoom(huge, 1)
    expect(fit).toBe(0.00001)
    expect(displayZoomPercent(fit)).toBe(0.001)
    expect(displayZoomFromSlider(displayZoomPercent(fit), minimumDisplayZoom(huge))).toBeGreaterThan(0)
    const state = manualAt(1)
    for (const zoom of [0, -1, NaN, Infinity]) expect(reduceDisplayZoom(state, { type: 'set', zoom }, huge)).toBe(state)
    for (const factor of [0, -1, NaN, Infinity]) expect(reduceDisplayZoom(state, { type: 'scale', factor }, huge)).toBe(state)
  })
  test('Fit never takes the 12 px operational text below 11 px', () => {
    expect(FIT_MIN_ZOOM).toBe(0.917)
    expect(12 * FIT_MIN_ZOOM).toBeGreaterThanOrEqual(11)
  })

  test('advice fits its whole height and narrowest width, up to 200 %, and scrolls below the text floor', () => {
    expect(fitDisplayZoom(advice({ extent: { kind: 'advice', minWidth: 500, width: 500, height: 300 } }), 1)).toBe(2)
    expect(fitDisplayZoom(advice({ extent: { kind: 'advice', minWidth: 1050, width: 1050, height: 300 } }), 1)).toBe(0.952)
    expect(fitDisplayZoom(advice({ extent: { kind: 'advice', minWidth: 1250, width: 1250, height: 300 } }), 1)).toBe(FIT_MIN_ZOOM)
    // Until the frame reports, the published height stands in.
    expect(fitDisplayZoom(advice({ body: { width: 1000, height: 760 } }), 1)).toBe(0.95)
    expect(fitDisplayZoom(advice(), 1)).toBe(FIT_MIN_ZOOM)
    // Rounded down: 734 / 620 fits at 118.3 %, never at 118.4 %.
    expect(fitDisplayZoom(advice({ body: { width: 1256, height: 734 }, extent: { kind: 'advice', minWidth: 660, width: 660, height: 620 } }), 1)).toBe(1.183)
  })

  test('a generated display fits the room it reported needing, is never magnified and scrolls below the text floor', () => {
    const extent = { kind: 'generated' as const, minWidth: 1, width: 1050, height: 600 }
    expect(fitDisplayZoom(generated({ extent }), 1)).toBe(0.952)
    expect(fitDisplayZoom(generated({ extent: { ...extent, width: 500, height: 300 } }), 1)).toBe(1)
    // A unit overview at 1280 x 800 asked about 51 % (about 6 px text) before the floor.
    expect(fitDisplayZoom(generated({ extent: { ...extent, width: 1960, height: 1180 } }), 1)).toBe(FIT_MIN_ZOOM)
    expect(fitDisplayZoom(generated({ extent: { ...extent, width: 5000 } }), 1)).toBe(FIT_MIN_ZOOM)
  })

  test('Fit on a generated display allows one correction after the next report, then stops', () => {
    const first = { kind: 'generated' as const, minWidth: 1, width: 1050, height: 600 }
    let state = reduceDisplayZoom(initialDisplayZoom(generated(), null), { type: 'toggle-fit' }, generated({ extent: first }))
    expect(state).toEqual({ zoom: 0.952, fit: true, auto: false, corrections: 1 })

    // Relaid out for its new size, the display needs more room: one correction.
    state = reduceDisplayZoom(state, { type: 'extent' }, generated({ extent: { ...first, width: 1080 } }))
    expect(state).toEqual({ zoom: 0.925, fit: true, auto: false, corrections: 0 })

    // Further reports never move it again: no oscillation across layouts.
    state = reduceDisplayZoom(state, { type: 'extent' }, generated({ extent: { ...first, width: 4000, height: 1200 } }))
    expect(state.zoom).toBe(0.925)

    // A new body size is a new fit, with its own correction; it keeps the room the display last needed.
    const settled = { ...first, width: 1080, height: 600 }
    state = reduceDisplayZoom(state, { type: 'body' }, generated({ body: { width: 2000, height: 1200 }, extent: settled }))
    expect(state).toEqual({ zoom: 1, fit: true, auto: false, corrections: 1 })
    state = reduceDisplayZoom(state, { type: 'body' }, generated({ body: { width: 1000, height: 600 }, extent: settled }))
    expect(state.zoom).toBe(0.925)
  })

  test('Fit on a generated display drawn whole below 100 % tries 100 %, then corrects once', () => {
    // At 60 % the frame is 1000/0.6 x 600/0.6 and the display needs no more: it may fit larger.
    const whole = { kind: 'generated' as const, minWidth: 1, width: 1667, height: 1000 }
    let state = reduceDisplayZoom(manualAt(0.6), { type: 'toggle-fit' }, generated({ extent: whole }))
    expect(state).toEqual({ zoom: 1, fit: true, auto: false, corrections: 1 })
    // Drawn for 100 %, it needs 1050 x 600: one correction to 95.2 %, then it stays.
    state = reduceDisplayZoom(state, { type: 'extent' }, generated({ extent: { ...whole, width: 1050, height: 600 } }))
    expect(state).toEqual({ zoom: 0.952, fit: true, auto: false, corrections: 0 })
    // Drawn whole at 100 %, it stays there.
    expect(reduceDisplayZoom(manualAt(0.6), { type: 'toggle-fit' }, generated({ extent: whole })).zoom).toBe(1)
    expect(reduceDisplayZoom({ zoom: 1, fit: true, auto: false, corrections: 1 }, { type: 'extent' }, generated({ extent: { ...whole, width: 1000, height: 600 } })).zoom).toBe(1)
  })

  test('Fit settled on a generated display follows window resizes without flip-flopping', () => {
    // Settled at 95.2 %: the display needs 1050 x 600 and the body is 1000 x 600.
    const needed = { kind: 'generated' as const, minWidth: 1, width: 1050, height: 600 }
    let state: DisplayZoomState = { zoom: 0.952, fit: true, auto: false, corrections: 0 }
    const zooms: number[] = []
    for (const width of [1002, 1004, 1006, 1008, 1010]) {
      state = reduceDisplayZoom(state, { type: 'body' }, generated({ body: { width, height: 600 }, extent: needed }))
      zooms.push(state.zoom)
    }
    expect(zooms).toEqual([0.954, 0.956, 0.958, 0.96, 0.961])
  })

  test('advice under Fit refits on every report and body change', () => {
    let state = reduceDisplayZoom(initialDisplayZoom(advice(), null), { type: 'toggle-fit' }, advice())
    expect(state.fit).toBe(true)
    state = reduceDisplayZoom(state, { type: 'extent' }, advice({ extent: { kind: 'advice', minWidth: 400, width: 400, height: 400 } }))
    expect(state.zoom).toBe(1.5)
    state = reduceDisplayZoom(state, { type: 'body' }, advice({ body: { width: 1000, height: 380 }, extent: { kind: 'advice', minWidth: 400, width: 400, height: 400 } }))
    expect(state.zoom).toBe(0.95)
    state = reduceDisplayZoom(state, { type: 'body' }, advice({ body: { width: 1000, height: 300 }, extent: { kind: 'advice', minWidth: 400, width: 400, height: 400 } }))
    expect(state.zoom).toBe(FIT_MIN_ZOOM)
  })

  test('any manual zoom turns Fit off, and toggling Fit off keeps the zoom', () => {
    const fittedState: DisplayZoomState = { zoom: 0.8, fit: true, auto: false, corrections: 1 }
    expect(reduceDisplayZoom(fittedState, { type: 'step', step: 'in' }, generated())).toEqual({ zoom: 0.9, fit: false, auto: false, corrections: 0 })
    expect(reduceDisplayZoom(fittedState, { type: 'set', zoom: 1.35 }, generated()).fit).toBe(false)
    expect(reduceDisplayZoom(fittedState, { type: 'scale', factor: 1.1 }, generated()).zoom).toBe(0.88)
    expect(reduceDisplayZoom(fittedState, { type: 'toggle-fit' }, generated())).toEqual({ zoom: 0.8, fit: false, auto: false, corrections: 0 })
    expect(reduceDisplayZoom(fittedState, { type: 'step', step: 'reset' }, generated()).zoom).toBe(1)
  })
})

describe('display zoom defaults', () => {
  test('a generated display that is no overview opens at 100 %', () => {
    expect(initialDisplayZoom(generated(), null)).toEqual({ zoom: 1, fit: false, auto: false, corrections: 0 })
  })

  test('an overview opens whole, never above 100 %, is held back until it is measured, and a zoom chosen by hand stays', () => {
    const canvas = { kind: 'advice' as const, minWidth: 1880, width: 1880, height: 1008, fit: 'complete' as const }
    const at = (width: number, height: number, extent: DisplayZoomContext['extent'] = canvas): DisplayZoomContext => ({ kind: extent?.kind ?? 'generated', body: { width, height }, extent, envelopeHeight: 0, overview: true })
    let state = initialDisplayZoom(at(990, 590, null), null)
    expect(state.zoom).toBe(1)
    expect(awaitsFirstFit(state)).toBe(true)
    // Whole, also where that takes its text below the floor other displays keep.
    state = reduceDisplayZoom(state, { type: 'extent' }, at(990, 590))
    expect(state.zoom).toBe(990 / 1880)
    expect(state.zoom).toBeLessThan(FIT_MIN_ZOOM)
    expect(awaitsFirstFit(state)).toBe(false)
    expect(storedDisplayZoom(state)).toBeNull()
    // It follows the window, and stops at 100 % where Fit would magnify.
    state = reduceDisplayZoom(state, { type: 'body' }, at(1500, 900))
    expect(state.zoom).toBe(1500 / 1880)
    state = reduceDisplayZoom(state, { type: 'body' }, at(3000, 2000))
    expect(state.zoom).toBe(1)
    expect(reduceDisplayZoom(state, { type: 'toggle-fit' }, at(3000, 2000)).zoom).toBeGreaterThan(1)
    // The person's own zoom stays through every size, and is what it opens at next time.
    state = reduceDisplayZoom(state, { type: 'step', step: 'reset' }, at(990, 590))
    state = reduceDisplayZoom(state, { type: 'body' }, at(700, 500))
    expect(state).toEqual({ zoom: 1, fit: false, auto: false, corrections: 0 })
    expect(initialDisplayZoom(at(990, 590), storedDisplayZoom(state)).zoom).toBe(1)
  })

  test('advice opens at Fit held to the text floor-100 % and follows its extent until the operator zooms', () => {
    let state = initialDisplayZoom(advice({ body: null }), null)
    expect(state).toEqual({ zoom: 1, fit: false, auto: true, corrections: 1 })
    state = reduceDisplayZoom(state, { type: 'body' }, advice())
    expect(state.zoom).toBe(FIT_MIN_ZOOM)
    state = reduceDisplayZoom(state, { type: 'extent' }, advice({ extent: { kind: 'advice', minWidth: 400, width: 400, height: 300 } }))
    expect(state.zoom).toBe(1)
    expect(storedDisplayZoom(state)).toBeNull()
    // Its correction spent, a report may only shrink it: a caption that re-wraps with the zoom cannot make it oscillate.
    state = reduceDisplayZoom(state, { type: 'extent' }, advice({ extent: { kind: 'advice', minWidth: 400, width: 400, height: 620 } }))
    expect(state.zoom).toBe(0.967)
    state = reduceDisplayZoom(state, { type: 'extent' }, advice({ extent: { kind: 'advice', minWidth: 400, width: 400, height: 300 } }))
    expect(state.zoom).toBe(0.967)

    state = reduceDisplayZoom(state, { type: 'step', step: 'out' }, advice())
    expect(state.auto).toBe(false)
    state = reduceDisplayZoom(state, { type: 'extent' }, advice({ extent: { kind: 'advice', minWidth: 400, width: 400, height: 2000 } }))
    expect(state.zoom).toBe(0.9)
    expect(storedDisplayZoom(state)).toEqual({ zoom: 0.9 })
  })

  test('a remembered zoom wins over the default; Fit is never remembered', () => {
    expect(initialDisplayZoom(advice(), { zoom: 1.5 }).zoom).toBe(1.5)
    expect(initialDisplayZoom(generated(), { zoom: 0.75 })).toEqual({ zoom: 0.75, fit: false, auto: false, corrections: 0 })
    // A fitted zoom belongs to the window it was fitted in: choosing Fit forgets the remembered zoom.
    const fittedState = reduceDisplayZoom(manualAt(0.75), { type: 'toggle-fit' }, generated({ extent: { kind: 'generated', minWidth: 1, width: 1050, height: 600 } }))
    expect(fittedState.fit).toBe(true)
    expect(storedDisplayZoom(fittedState)).toBeNull()
  })
})

describe('a display shown as a screen\'s surface', () => {
  // A unit's overview: declared generated until its frame reports a complete canvas.
  const canvas = { kind: 'advice' as const, minWidth: 1880, width: 1880, height: 1008, fit: 'complete' as const }
  const canvasFit = (size: { readonly width: number; readonly height: number }, extent: { readonly width: number; readonly height: number } = canvas): number =>
    Math.min(size.width / extent.width, size.height / extent.height)
  const pane = { width: 1280, height: 800 }

  test('opens fitted before the body is measured, whatever it shows, and nothing of it is remembered', () => {
    const overview = fittedDisplayZoom(generated({ body: null }))
    expect(overview).toEqual({ zoom: 1, fit: true, auto: false, corrections: 2 })
    expect(storedDisplayZoom(overview)).toBeNull()
    // The scene dashboard and an answer's advice alike.
    expect(fittedDisplayZoom(generated())).toMatchObject({ zoom: 1, fit: true, auto: false })
    expect(fittedDisplayZoom(advice({ body: null }))).toMatchObject({ zoom: 1, fit: true, auto: false })
    // Measured before its frame reports, it is still fitted and still owed its fit.
    expect(reduceDisplayZoom(overview, { type: 'body' }, generated({ body: pane }))).toEqual(overview)
  })

  test('a complete canvas takes its fit on the first extent report and refits through 1280×800 → 1920×1080 → 900×600', () => {
    let state = reduceDisplayZoom(fittedDisplayZoom(generated({ body: null })), { type: 'body' }, generated({ body: pane }))
    state = reduceDisplayZoom(state, { type: 'extent' }, advice({ body: pane, extent: canvas }))
    expect(state.fit).toBe(true)
    expect(state.zoom).toBe(canvasFit(pane))
    for (const size of [pane, { width: 1920, height: 1080 }, { width: 900, height: 600 }]) {
      const context = advice({ body: size, extent: canvas })
      state = reduceDisplayZoom(state, { type: 'body' }, context)
      expect(state.fit).toBe(true)
      expect(state.zoom).toBe(canvasFit(size))
      const frame = displayFrameGeometry({ ...context, body: size, zoom: state.zoom })
      expect(frame.boxWidth).toBeLessThanOrEqual(size.width + 1e-9)
      expect(frame.boxHeight).toBeLessThanOrEqual(size.height + 1e-9)
    }
  })

  test('a manual zoom ends Fit and survives a resize', () => {
    const context = advice({ body: pane, extent: canvas })
    const opened = reduceDisplayZoom(fittedDisplayZoom(generated({ body: pane })), { type: 'extent' }, context)
    expect(opened.fit).toBe(true)
    for (const action of [{ type: 'set', zoom: 0.75 }, { type: 'step', step: 'in' }, { type: 'step', step: 'reset' }, { type: 'scale', factor: 1.1 }] as const) {
      expect(reduceDisplayZoom(opened, action, context).fit).toBe(false)
    }
    let state = reduceDisplayZoom(opened, { type: 'set', zoom: 0.75 }, context)
    for (const size of [{ width: 1920, height: 1080 }, { width: 900, height: 600 }]) {
      state = reduceDisplayZoom(state, { type: 'body' }, advice({ body: size, extent: canvas }))
      expect(state).toEqual({ zoom: 0.75, fit: false, auto: false, corrections: 0 })
    }
    expect(reduceDisplayZoom(state, { type: 'extent' }, advice({ body: pane, extent: { ...canvas, height: 1100 } })).zoom).toBe(0.75)
  })

  test('the opening fit is the fit a Fit press gives, also where the canvas reports again once it is rescaled', () => {
    // Opened fitted, against an ordinary window in which Fit is pressed once the display has reported.
    const first = advice({ body: pane, extent: canvas })
    let opened = reduceDisplayZoom(fittedDisplayZoom(generated({ body: null })), { type: 'body' }, generated({ body: pane }))
    opened = reduceDisplayZoom(opened, { type: 'extent' }, first)
    let pressed = reduceDisplayZoom(initialDisplayZoom(generated({ body: null }), null), { type: 'body' }, generated({ body: pane }))
    pressed = reduceDisplayZoom(pressed, { type: 'extent' }, first)
    expect(pressed).toEqual({ zoom: 1, fit: false, auto: false, corrections: 0 })
    pressed = reduceDisplayZoom(pressed, { type: 'toggle-fit' }, first)
    expect(opened).toEqual(pressed)
    expect(opened).toEqual({ zoom: canvasFit(pane), fit: true, auto: false, corrections: 1 })

    // Rescaled, the canvas needs less room: both follow, so the first report did not spend the opening's correction.
    const settled = { ...canvas, minWidth: 1840, width: 1840, height: 990 }
    opened = reduceDisplayZoom(opened, { type: 'extent' }, advice({ body: pane, extent: settled }))
    pressed = reduceDisplayZoom(pressed, { type: 'extent' }, advice({ body: pane, extent: settled }))
    expect(opened).toEqual(pressed)
    expect(opened.zoom).toBe(canvasFit(pane, settled))
    // After that a report may only shrink either.
    const smaller = advice({ body: pane, extent: { ...canvas, minWidth: 1800, width: 1800, height: 960 } })
    expect(reduceDisplayZoom(opened, { type: 'extent' }, smaller)).toEqual(reduceDisplayZoom(pressed, { type: 'extent' }, smaller))
    expect(reduceDisplayZoom(opened, { type: 'extent' }, smaller).zoom).toBe(canvasFit(pane, settled))
  })

  test('an overview draws before it reports: until that report the surface holds it back, then shows it fitted', () => {
    // The order a browser showed at 1280×800 (body 1280×732): the window opens, its body is measured, the frame loads and
    // listens, the display connects and draws its 1880×1008 canvas in a 1280×732 frame, and only once it has rested does
    // it report its extent. Between the drawing and the report nothing reaches the zoom, so the canvas stood at 100 %.
    const measured = { width: 1280, height: 732 }
    let state = fittedDisplayZoom(generated({ body: null }))
    expect(awaitsFirstFit(state)).toBe(true)
    state = reduceDisplayZoom(state, { type: 'body' }, generated({ body: measured }))
    // Frame ready, connected, drawn: no action. The zoom is still the placeholder, and the state says so.
    expect(state).toEqual({ zoom: 1, fit: true, auto: false, corrections: 2 })
    expect(awaitsFirstFit(state)).toBe(true)
    expect(displayFrameGeometry({ kind: 'generated', zoom: state.zoom, body: measured, extent: null, envelopeHeight: 0 })).toMatchObject({ frameWidth: 1280, frameHeight: 732 })
    // A resize while it waits changes nothing of that.
    expect(awaitsFirstFit(reduceDisplayZoom(state, { type: 'body' }, generated({ body: { width: 1920, height: 1012 } })))).toBe(true)

    const reported = advice({ body: measured, extent: canvas })
    state = reduceDisplayZoom(state, { type: 'extent' }, reported)
    expect(state).toEqual({ zoom: canvasFit(measured), fit: true, auto: false, corrections: 1 })
    expect(awaitsFirstFit(state)).toBe(false)
    // Fitted, it is never held back again: not by a resize, a later report or Fit pressed off and on.
    expect(awaitsFirstFit(reduceDisplayZoom(state, { type: 'body' }, advice({ body: { width: 900, height: 532 }, extent: canvas })))).toBe(false)
    expect(awaitsFirstFit(reduceDisplayZoom(state, { type: 'extent' }, advice({ body: measured, extent: { ...canvas, height: 1100 } })))).toBe(false)
    const again = reduceDisplayZoom(reduceDisplayZoom(state, { type: 'toggle-fit' }, reported), { type: 'toggle-fit' }, reported)
    expect(again).toEqual(state)
  })

  test('nothing but a fit still owed its first report is held back', () => {
    // A zoom set by hand before the report is the person's, and shown.
    const opened = fittedDisplayZoom(generated())
    expect(awaitsFirstFit(reduceDisplayZoom(opened, { type: 'set', zoom: 0.75 }, generated()))).toBe(false)
    expect(awaitsFirstFit(reduceDisplayZoom(opened, { type: 'toggle-fit' }, generated()))).toBe(false)
    // A display that reported while another was shown is fitted from that report when it is shown again.
    expect(awaitsFirstFit(reduceDisplayZoom(opened, { type: 'body' }, advice({ extent: canvas })))).toBe(false)
    // An ordinary window's opening states owe nothing.
    expect(awaitsFirstFit(initialDisplayZoom(generated({ body: null }), null))).toBe(false)
    expect(awaitsFirstFit(initialDisplayZoom(advice({ body: null }), null))).toBe(false)
    expect(awaitsFirstFit(initialDisplayZoom(generated(), { zoom: 0.75 }))).toBe(false)
  })

  test('the scene dashboard opens at the fit a Fit press gives and takes the same one correction', () => {
    const needed = { kind: 'generated' as const, minWidth: 1, width: 1050, height: 600 }
    let opened = reduceDisplayZoom(fittedDisplayZoom(generated()), { type: 'extent' }, generated({ extent: needed }))
    let pressed = reduceDisplayZoom(initialDisplayZoom(generated(), null), { type: 'extent' }, generated({ extent: needed }))
    pressed = reduceDisplayZoom(pressed, { type: 'toggle-fit' }, generated({ extent: needed }))
    expect(opened).toEqual(pressed)
    expect(opened).toEqual({ zoom: 0.952, fit: true, auto: false, corrections: 1 })
    // Laid out again for 95.2 %, it needs more: one correction each, then both stay.
    for (const width of [1080, 4000]) {
      opened = reduceDisplayZoom(opened, { type: 'extent' }, generated({ extent: { ...needed, width } }))
      pressed = reduceDisplayZoom(pressed, { type: 'extent' }, generated({ extent: { ...needed, width } }))
      expect(opened).toEqual(pressed)
      expect(opened).toEqual({ zoom: 0.925, fit: true, auto: false, corrections: 0 })
    }
    // Drawn whole at 100 %, it stays at 100 %.
    expect(reduceDisplayZoom(fittedDisplayZoom(generated()), { type: 'extent' }, generated({ extent: { ...needed, width: 1000 } })).zoom).toBe(1)
  })
})

describe('display zoom storage', () => {
  test('remembers overview zoom per scene and Plant in a bounded list', () => {
    const storage = createMemoryStorage()
    const store = createDisplayZoomStore({ storageKey: 'zoom-test', limit: 2, storage })
    store.write(overviewZoomKey('scene-1', 'unit-a'), { zoom: 1.25 })
    store.write(overviewZoomKey('scene-1', 'unit-b'), { zoom: 0.75 })
    store.write(overviewZoomKey('scene-1', 'unit-a'), { zoom: 1.5 })
    store.write(overviewZoomKey('scene-1', 'unit-c'), { zoom: 2 })

    expect(store.read('scene-1:unit-a')).toEqual({ zoom: 1.5 })
    expect(store.read('scene-1:unit-b')).toBeNull()
    expect(store.read('scene-1:unit-c')).toEqual({ zoom: 2 })
    store.forget('scene-1:unit-a')
    expect(store.read('scene-1:unit-a')).toBeNull()
    expect(store.read('scene-1:unit-c')).toEqual({ zoom: 2 })
  })

  test('overview zoom goes to the given local storage and answer zoom to the session storage', () => {
    const local = createMemoryStorage()
    const session = createMemoryStorage()
    overviewZoomStore(local).write('scene-1:unit-a', { zoom: 1.1 })
    answerZoomStore(session).write('room/turn/call/key', { zoom: 0.9 })
    expect([...local.values.keys()]).toEqual(['leitbild.processDisplayZoom.v2'])
    expect([...session.values.keys()]).toEqual(['leitbild.processDisplayAnswerZoom.v2'])
  })

  test('rejects unreadable storage visibly instead of overwriting it', () => {
    const storage = createMemoryStorage()
    const store = createDisplayZoomStore({ storageKey: 'zoom-test', limit: 10, storage })
    storage.setItem('zoom-test', '[["scene-1:unit-a",{"zoom":9}]]')
    expect(() => store.read('scene-1:unit-a')).toThrow('out of range')
    expect(() => store.write('scene-1:unit-b', { zoom: 1 })).toThrow('out of range')
    storage.setItem('zoom-test', '[["scene-1:unit-a",{"zoom":0.51,"fit":true}]]')
    expect(() => store.read('scene-1:unit-a')).toThrow('unknown fields: fit')
    storage.setItem('zoom-test', 'not json')
    expect(() => store.read('scene-1:unit-a')).toThrow('invalid JSON')
  })
})
