import { describe, expect, test } from 'bun:test'
import { fitVideoWithin, getMediaKind } from './media'

describe('getMediaKind', () => {
  test('distinguishes photos and videos by MIME type', () => {
    expect(getMediaKind(new Blob([], { type: 'image/jpeg' }))).toBe('image')
    expect(getMediaKind(new Blob([], { type: 'video/mp4' }))).toBe('video')
    expect(getMediaKind(new Blob([], { type: 'application/pdf' }))).toBeNull()
    expect(getMediaKind(new Blob([]))).toBeNull()
  })
})

describe('fitVideoWithin', () => {
  test('limits only the long side and keeps the aspect ratio', () => {
    expect(fitVideoWithin(1920, 1080)).toEqual({ width: 1280, height: 720 })
    expect(fitVideoWithin(1080, 1920)).toEqual({ width: 720, height: 1280 })
  })

  test('does not upscale small videos and rounds to even dimensions', () => {
    expect(fitVideoWithin(321, 241)).toEqual({ width: 320, height: 240 })
  })

  test('rejects invalid dimensions', () => {
    expect(() => fitVideoWithin(0, 720)).toThrow('Invalid video dimensions')
    expect(() => fitVideoWithin(Number.NaN, 720)).toThrow('Invalid video dimensions')
  })
})
