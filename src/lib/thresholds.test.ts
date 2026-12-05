import { describe, expect, test } from 'bun:test'
import type { Cat, ThresholdRule, VomitRecord, VomitType } from '../types'
import { evaluateNewRecord, evaluateRules } from './thresholds'

const cats: Cat[] = [{ id: 'c1', name: '나비' }]

const now = new Date('2026-08-13T12:00:00')

function rec(datetime: Date, catId = 'c1', types: VomitType[] = ['food']): VomitRecord {
  return {
    id: Math.random().toString(36).slice(2),
    datetime: datetime.toISOString(),
    catId,
    types,
    memo: '',
    createdAt: datetime.toISOString(),
    updatedAt: datetime.toISOString(),
  }
}

const rule1d: ThresholdRule = { id: 'r1', catId: 'c1', windowDays: 1, maxCount: 3, type: null, enabled: true }

describe('evaluateRules', () => {
  test('4 times within 24 hours violates a 3-or-more rule', () => {
    const records = [
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
      rec(new Date('2026-08-13T10:00:00')),
      rec(new Date('2026-08-13T11:30:00')),
    ]
    const violations = evaluateRules([rule1d], records, cats, now)
    expect(violations).toHaveLength(1)
    expect(violations[0].count).toBe(4)
    expect(violations[0].catName).toBe('나비')
  })

  test('2 times is not a violation', () => {
    const records = [
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
    ]
    expect(evaluateRules([rule1d], records, cats, now)).toHaveLength(0)
  })

  test('exactly 3 times is a violation (at-least rule)', () => {
    const records = [
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
      rec(new Date('2026-08-13T10:00:00')),
    ]
    const violations = evaluateRules([rule1d], records, cats, now)
    expect(violations).toHaveLength(1)
    expect(violations[0].count).toBe(3)
  })

  test('excludes records outside the window', () => {
    const records = [
      rec(new Date('2026-08-10T06:00:00')), // 3 days ago
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
      rec(new Date('2026-08-13T10:00:00')),
      rec(new Date('2026-08-13T11:00:00')),
    ]
    const violations = evaluateRules([rule1d], records, cats, now)
    expect(violations).toHaveLength(1)
    expect(violations[0].count).toBe(4) // outside-window record not counted
  })

  test('cat filter: excludes records from other cats', () => {
    const records = [
      rec(new Date('2026-08-13T06:00:00'), 'c1'),
      rec(new Date('2026-08-13T07:00:00'), 'c1'),
      rec(new Date('2026-08-13T08:00:00'), 'c1'),
      rec(new Date('2026-08-13T09:00:00'), 'c1'),
      rec(new Date('2026-08-13T11:00:00'), 'c2'), // not the target cat
    ]
    const violations = evaluateRules([rule1d], records, cats, now)
    expect(violations).toHaveLength(1)
    expect(violations[0].count).toBe(4)
  })

  test('type filter: inclusion matching (counts multi-type records)', () => {
    const rule = { ...rule1d, type: 'bloody' as const }
    const records = [
      rec(new Date('2026-08-13T06:00:00')), // food
      rec(new Date('2026-08-13T07:00:00'), 'c1', ['bloody']),
      rec(new Date('2026-08-13T08:00:00'), 'c1', ['food', 'bloody']), // multi-kind: include matching
      rec(new Date('2026-08-13T09:00:00'), 'c1', ['bloody']),
      rec(new Date('2026-08-13T10:00:00'), 'c1', ['bloody']),
    ]
    const violations = evaluateRules([rule], records, cats, now)
    expect(violations).toHaveLength(1)
    expect(violations[0].count).toBe(4)
  })

  test('ignores disabled rules', () => {
    const records = [rec(new Date('2026-08-13T06:00:00')), rec(new Date('2026-08-13T08:00:00')), rec(new Date('2026-08-13T10:00:00')), rec(new Date('2026-08-13T11:00:00'))]
    expect(evaluateRules([{ ...rule1d, enabled: false }], records, cats, now)).toHaveLength(0)
  })
})

describe('addRecord alert simulation (evaluateNewRecord)', () => {
  test('adding the 3rd after 2 yields one alert (threshold reached)', () => {
    const before = [
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
    ]
    const created = rec(new Date('2026-08-13T10:00:00'))
    const newAlerts = evaluateNewRecord([rule1d], before, cats, created, now)
    expect(newAlerts).toHaveLength(1)
    expect(newAlerts[0].count).toBe(3)
  })

  test('no alert when below threshold (3-count rule from 0 or 1)', () => {
    const created = rec(new Date('2026-08-13T10:00:00'))
    expect(evaluateNewRecord([rule1d], [], cats, created, now)).toHaveLength(0)
    const one = [rec(new Date('2026-08-13T06:00:00'))]
    expect(evaluateNewRecord([rule1d], one, cats, created, now)).toHaveLength(0)
  })

  test('alerts on a matching record even when already violating (re-alerts at-least rule)', () => {
    const existing = [
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
      rec(new Date('2026-08-13T10:00:00')),
      rec(new Date('2026-08-13T11:00:00')),
    ]
    const created = rec(new Date('2026-08-13T11:30:00'))
    const newAlerts = evaluateNewRecord([rule1d], existing, cats, created, now)
    expect(newAlerts).toHaveLength(1)
    expect(newAlerts[0].count).toBe(5)
  })

  test('adding a past-dated record does not affect the window count, so no alert', () => {
    const existing = [
      rec(new Date('2026-08-13T06:00:00')),
      rec(new Date('2026-08-13T08:00:00')),
    ]
    const created = rec(new Date('2026-08-10T09:00:00')) // adding a record from 3 days ago
    expect(evaluateNewRecord([rule1d], existing, cats, created, now)).toHaveLength(0)
  })

  test('non-matching record: no alert for an already-met hairball rule, only for the any-type rule', () => {
    const anyRule: ThresholdRule = { id: 'r3', catId: 'c1', windowDays: 7, maxCount: 5, type: null, enabled: true }
    const hairballRule: ThresholdRule = { id: 'r2', catId: 'c1', windowDays: 7, maxCount: 2, type: 'hairball', enabled: true }
    const existing = [
      rec(new Date('2026-08-12T06:00:00'), 'c1', ['hairball']),
      rec(new Date('2026-08-12T10:00:00'), 'c1', ['hairball']), // hairball x2 → hairball rule already met
      rec(new Date('2026-08-13T06:00:00')), // food
      rec(new Date('2026-08-13T08:00:00')), // food
    ]
    const created = rec(new Date('2026-08-13T10:00:00')) // food → crosses any-kind 5th, doesn't match hairball rule
    const newAlerts = evaluateNewRecord([anyRule, hairballRule], existing, cats, created, now)
    expect(newAlerts).toHaveLength(1)
    expect(newAlerts[0].rule.id).toBe(anyRule.id)
    expect(newAlerts[0].count).toBe(5)
  })

  test('matching record: alerts for every affected rule', () => {
    const anyRule: ThresholdRule = { id: 'r3', catId: 'c1', windowDays: 7, maxCount: 5, type: null, enabled: true }
    const hairballRule: ThresholdRule = { id: 'r2', catId: 'c1', windowDays: 7, maxCount: 2, type: 'hairball', enabled: true }
    const existing = [
      rec(new Date('2026-08-12T06:00:00'), 'c1', ['hairball']), // hairball x1
      rec(new Date('2026-08-13T06:00:00')), // food
      rec(new Date('2026-08-13T08:00:00')), // food
      rec(new Date('2026-08-13T10:00:00')), // food
    ]
    const created = rec(new Date('2026-08-13T11:00:00'), 'c1', ['hairball', 'food'])
    const newAlerts = evaluateNewRecord([anyRule, hairballRule], existing, cats, created, now)
    expect(newAlerts).toHaveLength(2)
  })
})
