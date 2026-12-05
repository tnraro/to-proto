import { describe, expect, test } from 'bun:test'
import {
  beginDrag,
  createDragSession,
  endDrag,
  moveDrag,
  type DragContext,
  type DragTarget,
  type ScrollContainer,
} from './dragSession'

function target(opts: { excluded?: boolean; inside?: boolean } = {}): DragTarget {
  return {
    closest: () => (opts.excluded ? {} : null),
  }
}

function container(scrollTop: number, inside: boolean): ScrollContainer {
  return { scrollTop, contains: () => inside }
}

function ctx(scrollTop: number, inside: boolean, sheetHeight = 400): DragContext {
  return { container: container(scrollTop, inside), sheetHeight }
}

describe('dragSession', () => {
  test('stays idle when starting on an excluded element', () => {
    const s = beginDrag(createDragSession(), target({ excluded: true }), 10)
    expect(s.state).toBe('idle')
  })

  test('movement under 10px down stays pressed without preventDefault', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    const r = moveDrag(s, 108, ctx(0, true))
    s = r.session
    expect(s.state).toBe('pressed')
    expect(r.preventDefault).toBe(false)
  })

  test('switches to dragging after 10px down at the top (takeover)', () => {
    let s = beginDrag(createDragSession(), target({ inside: true }), 100)
    s = moveDrag(s, 110, ctx(0, true)).session
    expect(s.state).toBe('dragging')
    expect(s.dragY).toBe(0)
  })

  test('takeover sets preventDefault', () => {
    const s = beginDrag(createDragSession(), target(), 100)
    const r = moveDrag(s, 110, ctx(0, true))
    expect(r.preventDefault).toBe(true)
  })

  test('moving up resets pull and later downward movement accumulates again', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    s = moveDrag(s, 96, ctx(0, true)).session // up → pull 0
    s = moveDrag(s, 92, ctx(0, true)).session // up → pull 0
    s = moveDrag(s, 96, ctx(0, true)).session // down 4 → pull 4
    s = moveDrag(s, 100, ctx(0, true)).session // down 4 → pull 8 < 10
    expect(s.state).toBe('pressed')
    s = moveDrag(s, 106, ctx(0, true)).session // down 6 → pull 14 ≥ 10
    expect(s.state).toBe('dragging')
  })

  test('no takeover when moving down in scrolled content (not at the top)', () => {
    let s = beginDrag(createDragSession(), target({ inside: true }), 100)
    s = moveDrag(s, 120, ctx(200, true)).session
    expect(s.state).toBe('pressed')
  })

  test('chain-pull: take over after scrolling reaches the top and movement continues down', () => {
    let s = beginDrag(createDragSession(), target({ inside: true }), 100)
    // scroll-up phase (scrollTop 200 → 0) — no takeover
    s = moveDrag(s, 90, ctx(200, true)).session
    s = moveDrag(s, 40, ctx(120, true)).session
    s = moveDrag(s, 10, ctx(40, true)).session
    expect(s.state).toBe('pressed')
    // after reaching the top, move down — takeover once 10px accumulate
    s = moveDrag(s, 14, ctx(0, true)).session
    s = moveDrag(s, 20, ctx(0, true)).session
    expect(s.state).toBe('dragging')
    expect(s.dragY).toBe(0)
  })

  test('dragY follows the finger while dragging', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    s = moveDrag(s, 110, ctx(0, true)).session // takeover, origin 110
    const r = moveDrag(s, 150, ctx(0, true))
    s = r.session
    expect(s.dragY).toBe(40)
    expect(r.preventDefault).toBe(true)
  })

  test('dragY never goes below 0 while dragging upward', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    s = moveDrag(s, 120, ctx(0, true)).session
    s = moveDrag(s, 90, ctx(0, true)).session
    expect(s.dragY).toBe(0)
  })

  test('releasing after dragging more than 25% closes', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    s = moveDrag(s, 110, ctx(0, true)).session // origin 110
    s = moveDrag(s, 220, ctx(0, true)).session // 110px > 400*0.25
    const r = endDrag(s, ctx(0, true))
    expect(r.close).toBe(true)
    expect(r.session.state).toBe('idle')
  })

  test('releasing under 25% does not close and resets state', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    s = moveDrag(s, 110, ctx(0, true)).session
    s = moveDrag(s, 140, ctx(0, true)).session // 30px < 100
    const r = endDrag(s, ctx(0, true))
    expect(r.close).toBe(false)
    expect(r.session.state).toBe('idle')
  })

  test('releasing while pressed does not close', () => {
    const s = beginDrag(createDragSession(), target(), 100)
    const r = endDrag(s, ctx(0, true))
    expect(r.close).toBe(false)
  })

  test('starting outside the scroll container (header) takes over regardless of scrollTop', () => {
    let s = beginDrag(createDragSession(), target({ inside: false }), 100)
    s = moveDrag(s, 120, ctx(500, false)).session
    expect(s.state).toBe('dragging')
  })

  test('treats a missing container as the top', () => {
    let s = beginDrag(createDragSession(), target(), 100)
    s = moveDrag(s, 115, { container: null, sheetHeight: 400 }).session
    expect(s.state).toBe('dragging')
  })
})
