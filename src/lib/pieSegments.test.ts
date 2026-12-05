import { describe, expect, test } from 'bun:test'
import { pieSegments } from './pieSegments'
import { VOMIT_TYPES, type VomitType } from '../types'

describe('pieSegments', () => {
  test('returns no segments for an empty list', () => {
    expect(pieSegments([])).toEqual([])
  })

  test('a single type spans the full 0-100% circle', () => {
    const segs = pieSegments([{ type: 'food', count: 3 }])
    expect(segs).toEqual([{ color: VOMIT_TYPES.food.hex, start: 0, end: 100 }])
  })

  test('multiple types produce proportional segments', () => {
    const segs = pieSegments([
      { type: 'food', count: 1 },
      { type: 'hairball', count: 1 },
    ])
    expect(segs).toHaveLength(2)
    expect(segs[0]).toEqual({ color: VOMIT_TYPES.food.hex, start: 0, end: 50 })
    expect(segs[1]).toEqual({ color: VOMIT_TYPES.hairball.hex, start: 50, end: 100 })
  })

  test('computes start/end for unequal ratios', () => {
    const segs = pieSegments([
      { type: 'foam', count: 2 },
      { type: 'bile', count: 1 },
      { type: 'bloody', count: 1 },
    ])
    expect(segs).toEqual([
      { color: VOMIT_TYPES.foam.hex, start: 0, end: 50 },
      { color: VOMIT_TYPES.bile.hex, start: 50, end: 75 },
      { color: VOMIT_TYPES.bloody.hex, start: 75, end: 100 },
    ])
  })

  test('keeps all eight types without merging', () => {
    const items = (Object.keys(VOMIT_TYPES) as VomitType[]).map((type) => ({ type, count: 1 }))
    const segs = pieSegments(items)
    expect(segs).toHaveLength(8)
    expect(segs[0].start).toBe(0)
    expect(segs[7].end).toBe(100)
  })

  test('preserves input order (count descending)', () => {
    const segs = pieSegments([
      { type: 'food', count: 5 },
      { type: 'other', count: 1 },
    ])
    expect(segs[0].color).toBe(VOMIT_TYPES.food.hex)
    expect(segs[1].color).toBe(VOMIT_TYPES.other.hex)
  })
})
