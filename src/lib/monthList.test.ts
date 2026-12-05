import { describe, expect, test } from 'bun:test'
import { blockOffset, blockWindow, monthFromIndex, monthHeight, monthIndex, rowsInMonth, type MonthLayout } from './monthList'

const LAYOUT: MonthLayout = { headerH: 64, rowH: 52 }

describe('monthIndex / monthFromIndex', () => {
  test('round-trips', () => {
    for (const d of [new Date(2026, 7, 15), new Date(1999, 11, 1), new Date(2050, 0, 1)]) {
      const idx = monthIndex(d)
      const back = monthFromIndex(idx)
      expect(back.getFullYear()).toBe(d.getFullYear())
      expect(back.getMonth()).toBe(d.getMonth())
    }
  })

  test('months before REF_YEAR get negative indices', () => {
    expect(monthIndex(new Date(1999, 11, 1))).toBe(-1)
    expect(monthIndex(new Date(1999, 0, 1))).toBe(-12)
  })

  test('round-trips negative indices', () => {
    expect(monthFromIndex(-1).getMonth()).toBe(11)
    expect(monthFromIndex(-1).getFullYear()).toBe(1999)
  })
})

describe('rowsInMonth', () => {
  test('2026-08 (starts Saturday, 31 days) → 6 rows', () => {
    expect(rowsInMonth(monthIndex(new Date(2026, 7, 1)))).toBe(6)
  })

  test('2026-02 (starts Sunday, 28 days) → 4 rows', () => {
    expect(rowsInMonth(monthIndex(new Date(2026, 1, 1)))).toBe(4)
  })

  test('2024-02 (starts Thursday, 29 days) → 5 rows', () => {
    expect(rowsInMonth(monthIndex(new Date(2024, 1, 1)))).toBe(5)
  })
})

describe('monthHeight', () => {
  test('height = header + rows × row height', () => {
    const idx = monthIndex(new Date(2026, 7, 1)) // 6 rows
    expect(monthHeight(idx, LAYOUT)).toBe(64 + 6 * 52)
  })

  test('a four-row month has the minimum height', () => {
    const idx = monthIndex(new Date(2026, 1, 1))
    expect(monthHeight(idx, LAYOUT)).toBe(64 + 4 * 52)
  })
})

describe('blockWindow', () => {
  const FEB = monthIndex(new Date(2026, 1, 1))
  const JAN = FEB - 1

  test('anchor block starts at local top 0 (matches machine coordinates)', () => {
    const blocks = blockWindow(FEB, 0, 300, LAYOUT)
    expect(blocks[0].idx).toBe(FEB)
    expect(blocks[0].top).toBe(0)
  })

  test('always covers the viewport [viewTop, viewTop+vh]', () => {
    const vh = 300
    for (const viewTop of [0, 100, 271, 272]) {
      const blocks = blockWindow(FEB, viewTop, vh, LAYOUT)
      expect(blocks[0].top).toBeLessThanOrEqual(viewTop)
      const last = blocks[blocks.length - 1]
      expect(last.top + last.height).toBeGreaterThanOrEqual(viewTop + vh)
    }
  })

  test('negative viewTop (snap tween) includes the preceding block', () => {
    const blocks = blockWindow(FEB, -50, 300, LAYOUT)
    expect(blocks[0].idx).toBe(JAN)
    expect(blocks[0].top).toBeLessThanOrEqual(-50)
    expect(blocks.find((b) => b.idx === FEB)?.top).toBe(0)
  })

  test('blocks are contiguous in index and position', () => {
    const blocks = blockWindow(FEB, 100, 300, LAYOUT)
    for (let i = 1; i < blocks.length; i++) {
      expect(blocks[i].idx).toBe(blocks[i - 1].idx + 1)
      expect(blocks[i].top).toBe(blocks[i - 1].top + blocks[i - 1].height)
    }
  })

  test('returns at least one block when vh is 0', () => {
    expect(blockWindow(FEB, 0, 0, LAYOUT).length).toBeGreaterThan(0)
  })
})

describe('blockOffset', () => {
  const FEB = monthIndex(new Date(2026, 1, 1))
  const JAN = FEB - 1
  const MAR = FEB + 1

  test('the same anchor yields 0', () => {
    expect(blockOffset(FEB, FEB, LAYOUT)).toBe(0)
  })

  test('the next month offsets by the anchor height', () => {
    expect(blockOffset(FEB, MAR, LAYOUT)).toBe(monthHeight(FEB, LAYOUT))
  })

  test('the previous month offsets by the negative height', () => {
    expect(blockOffset(FEB, JAN, LAYOUT)).toBe(-monthHeight(JAN, LAYOUT))
  })

  test('accumulates across months (symmetric both ways)', () => {
    const two = monthHeight(FEB, LAYOUT) + monthHeight(MAR, LAYOUT)
    expect(blockOffset(FEB, MAR + 1, LAYOUT)).toBe(two)
    expect(blockOffset(MAR + 1, FEB, LAYOUT)).toBe(-two)
  })
})
