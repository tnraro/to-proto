import { describe, expect, test } from 'bun:test'
import { beginSwipe, createSwipeSession, endSwipe, moveSwipe } from './horizontalSwipe'

describe('horizontalSwipe', () => {
  test('starts dx tracking once horizontal dominance is confirmed', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    const r = moveSwipe(s, 120, 103)
    s = r.session
    expect(s.state).toBe('horizontal')
    expect(r.dx).toBe(20)
  })

  test('ignores dx once vertical dominance is confirmed (yields to scroll)', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 103, 130).session
    expect(s.state).toBe('vertical')
    const r = moveSwipe(s, 160, 160)
    expect(r.dx).toBe(0)
    expect(r.session.state).toBe('vertical')
  })

  test('locks to the larger axis on diagonal movement', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 120, 110).session
    expect(s.state).toBe('horizontal')
    let s2 = beginSwipe(createSwipeSession(), 100, 100)
    s2 = moveSwipe(s2, 110, 120).session
    expect(s2.state).toBe('vertical')
  })

  test('stays pressed for small movement before dominance is confirmed', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 104, 101).session
    expect(s.state).toBe('pressed')
    expect(s.dx).toBe(0)
  })

  test('clamps dx to ±96', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 100, 100).session // dominance must be confirmed first
    s = moveSwipe(s, 200, 100).session
    expect(s.dx).toBe(96)
  })

  test('left swipe of 60px or more yields change -1', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 100, 100).session
    s = moveSwipe(s, 30, 100).session
    const r = endSwipe(s)
    expect(r.change).toBe(-1)
  })

  test('right swipe of 60px or more yields change +1', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 100, 100).session
    s = moveSwipe(s, 180, 100).session
    const r = endSwipe(s)
    expect(r.change).toBe(1)
  })

  test('below threshold yields change 0', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 100, 100).session
    s = moveSwipe(s, 140, 100).session
    const r = endSwipe(s)
    expect(r.change).toBe(0)
  })

  test('release while pressed yields change 0 and resets session', () => {
    const s = beginSwipe(createSwipeSession(), 100, 100)
    const r = endSwipe(s)
    expect(r.change).toBe(0)
    expect(r.session.state).toBe('idle')
  })

  test('release after vertical lock yields change 0', () => {
    let s = beginSwipe(createSwipeSession(), 100, 100)
    s = moveSwipe(s, 103, 140).session
    const r = endSwipe(s)
    expect(r.change).toBe(0)
  })

  test('ignores move while idle', () => {
    const r = moveSwipe(createSwipeSession(), 200, 200)
    expect(r.dx).toBe(0)
  })
})
