import { describe, expect, test } from 'bun:test'
import { monthIndex, type MonthLayout } from './monthList'
import {
  beginMonthScroll,
  createMonthScroll,
  endMonthScroll,
  moveMonthScroll,
  normalizeWheelDelta,
} from './monthScroll'

const LAYOUT: MonthLayout = { headerH: 64, rowH: 52 }
// 2026-02: 4 rows (h=272), 2026-01: 5 rows (h=324), 2026-03: 5 rows (h=324)
const FEB = monthIndex(new Date(2026, 1, 1))
const JAN = FEB - 1
const MAR = FEB + 1
const DEC = FEB - 2

describe('begin / move (session)', () => {
  test('begin starts in pressed', () => {
    const s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    expect(s.session).toBe('pressed')
  })

  test('movement below the threshold stays pressed and keeps position', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 108, 10, LAYOUT).state
    expect(s.session).toBe('pressed')
    expect(s.viewTop).toBe(0)
  })

  test('reaching the threshold switches to dragging with a stable position (takeover)', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    const r = moveMonthScroll(s, 115, 10, LAYOUT)
    expect(r.state.session).toBe('dragging')
    expect(r.active).toBe(true)
    expect(r.state.viewTop).toBe(0)
  })
})

describe('move (drag)', () => {
  test('dragging up increases viewTop (the first 10px are consumed by takeover)', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 200, 0)
    s = moveMonthScroll(s, 185, 10, LAYOUT).state // takeover (15px)
    s = moveMonthScroll(s, 150, 20, LAYOUT).state
    expect(s.anchorIdx).toBe(FEB)
    expect(s.viewTop).toBe(35)
  })

  test('dragging down shifts to the previous month anchor (continuity)', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 120, 10, LAYOUT).state // takeover (+20)
    s = moveMonthScroll(s, 160, 20, LAYOUT).state // viewTop -40 → JAN
    expect(s.anchorIdx).toBe(JAN)
    expect(s.viewTop).toBe(324 - 40)
  })

  test('dragging up shifts to the next month anchor (continuity)', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 300, 0)
    s = moveMonthScroll(s, 180, 20, LAYOUT).state // takeover
    s = moveMonthScroll(s, -100, 30, LAYOUT).state // viewTop 280 > 272
    expect(s.anchorIdx).toBe(MAR)
    expect(s.viewTop).toBe(280 - 272)
  })

  test('a single gesture can shift several months', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 300, 0)
    s = moveMonthScroll(s, 180, 20, LAYOUT).state // takeover
    s = moveMonthScroll(s, -420, 30, LAYOUT).state // viewTop 600 → two months
    expect(s.anchorIdx).toBe(FEB + 2)
    expect(s.viewTop).toBe(600 - 272 - 324)
  })
})

describe('end (snap decision)', () => {
  test('releasing while pressed yields change 0', () => {
    const s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(0)
    expect(r.state.session).toBe('idle')
  })

  test('moving more than half (50%) advances to the next month', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 85, 100, LAYOUT).state // takeover
    s = moveMonthScroll(s, -115, 1000, LAYOUT).state // viewTop 200 > 136, velocity 0.22
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
  })

  test('stopping just past the boundary keeps the new anchor', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 115, 100, LAYOUT).state // takeover (+15)
    s = moveMonthScroll(s, 415, 800, LAYOUT).state // viewTop -300 → JAN 24, velocity 0.39
    const r = endMonthScroll(s, LAYOUT)
    expect(s.anchorIdx).toBe(JAN)
    expect(r.change).toBe(0)
  })

  test('stopping slightly past the boundary returns to the previous position', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 115, 100, LAYOUT).state // takeover (+15)
    s = moveMonthScroll(s, 155, 400, LAYOUT).state // viewTop -40 → JAN 284, velocity 0.14
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
  })

  test('an intermediate position snaps back', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 85, 100, LAYOUT).state // takeover
    s = moveMonthScroll(s, 35, 400, LAYOUT).state // viewTop 50, velocity 0.16
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(0)
  })

  test('even a slow long drag is judged by ratio', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 110, 400, LAYOUT).state // takeover
    s = moveMonthScroll(s, 250, 800, LAYOUT).state // viewTop 140, velocity 0.19
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
  })

  test('a fast upward flick advances regardless of distance', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 200, 0)
    s = moveMonthScroll(s, 190, 20, LAYOUT).state // takeover
    s = moveMonthScroll(s, 160, 30, LAYOUT).state // viewTop 30, velocity -1.33
    expect(s.viewTop).toBe(30)
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
  })

  test('a fast downward flick goes to the previous month', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 110, 20, LAYOUT).state // takeover
    s = moveMonthScroll(s, 160, 30, LAYOUT).state // viewTop -50 → JAN 274, velocity 2
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(-1)
    expect(r.state.anchorIdx).toBe(JAN)
  })

  test('a downward flick past the boundary moves one month from the current anchor without stacking', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 130, 20, LAYOUT).state // takeover (+30 → shifts to JAN)
    s = moveMonthScroll(s, 190, 30, LAYOUT).state // viewTop -60 → JAN 264, velocity 3
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(-1)
    expect(r.state.anchorIdx).toBe(JAN)
  })

  test('a flick after a long upward drag moves from the current anchor without stacking', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 300, 0)
    s = moveMonthScroll(s, 180, 20, LAYOUT).state // takeover
    s = moveMonthScroll(s, -100, 30, LAYOUT).state // viewTop 280 → MAR, velocity -13
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
    expect(r.state.anchorIdx).toBe(MAR)
  })

  test('a slow release after dragging down less than half returns to the original month (position rule)', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 200, 0)
    s = moveMonthScroll(s, 230, 100, LAYOUT).state // takeover (+30)
    s = moveMonthScroll(s, 300, 500, LAYOUT).state // viewTop -70 → JAN 254 (> half), velocity 0.2
    expect(s.anchorIdx).toBe(JAN)
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
    expect(r.state.anchorIdx).toBe(FEB)
  })

  test('a slow release after dragging down more than half moves to the previous month', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 200, 0)
    s = moveMonthScroll(s, 230, 100, LAYOUT).state // takeover
    s = moveMonthScroll(s, 400, 500, LAYOUT).state // viewTop -170 → JAN 154 (< half), velocity 0.4
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(0)
    expect(r.state.anchorIdx).toBe(JAN)
  })

  test('upward flick after a downward drag: target is the start anchor ± 1', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 300, 0)
    s = moveMonthScroll(s, 420, 100, LAYOUT).state // takeover
    s = moveMonthScroll(s, 1060, 400, LAYOUT).state // slow downward drag of 640px → DEC 8
    expect(s.anchorIdx).toBe(DEC)
    s = moveMonthScroll(s, 760, 430, LAYOUT).state // fast upward flick → viewTop 308, velocity -10
    expect(s.anchorIdx).toBe(DEC)
    const r = endMonthScroll(s, LAYOUT)
    expect(r.change).toBe(1)
    expect(r.state.anchorIdx).toBe(MAR) // three months ahead of the release anchor (DEC)
  })
})

describe('normalizeWheelDelta', () => {
  test('keeps pixel mode as-is', () => {
    expect(normalizeWheelDelta(120, 0, 800)).toBe(120)
  })

  test('multiplies line mode by 16', () => {
    expect(normalizeWheelDelta(3, 1, 800)).toBe(48)
  })

  test('page mode scales by viewport height', () => {
    expect(normalizeWheelDelta(2, 2, 800)).toBe(1600)
  })
})

describe('input handoff (begin from another session)', () => {
  test('begin discards the residual session and restarts while keeping position', () => {
    let s = beginMonthScroll(createMonthScroll(FEB), 100, 0)
    s = moveMonthScroll(s, 130, 10, LAYOUT).state // dragging, viewTop 0
    s = beginMonthScroll(s, 500, 100)
    expect(s.session).toBe('pressed')
    expect(s.anchorIdx).toBe(FEB)
    expect(s.viewTop).toBe(0)
    expect(s.startAnchorIdx).toBe(FEB)
    expect(s.samples).toEqual([{ t: 100, y: 500 }])
  })

  test('preserves position even mid-handoff (e.g. interrupted tween)', () => {
    let s = { ...createMonthScroll(FEB), viewTop: 120 } // abnormal state (mid-tween)
    s = beginMonthScroll(s, 400, 200)
    expect(s.session).toBe('pressed')
    expect(s.viewTop).toBe(120)
  })
})
