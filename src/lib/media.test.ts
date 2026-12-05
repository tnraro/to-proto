import { describe, expect, test } from 'bun:test'
import { fitVideoWithin, getMediaKind } from './media'

describe('getMediaKind', () => {
  test('MIME 기준으로 사진과 영상을 구분', () => {
    expect(getMediaKind(new Blob([], { type: 'image/jpeg' }))).toBe('image')
    expect(getMediaKind(new Blob([], { type: 'video/mp4' }))).toBe('video')
    expect(getMediaKind(new Blob([], { type: 'application/pdf' }))).toBeNull()
    expect(getMediaKind(new Blob([]))).toBeNull()
  })
})

describe('fitVideoWithin', () => {
  test('긴 변만 제한하고 비율을 유지', () => {
    expect(fitVideoWithin(1920, 1080)).toEqual({ width: 1280, height: 720 })
    expect(fitVideoWithin(1080, 1920)).toEqual({ width: 720, height: 1280 })
  })

  test('작은 영상은 확대하지 않고 짝수 크기로 보정', () => {
    expect(fitVideoWithin(321, 241)).toEqual({ width: 320, height: 240 })
  })

  test('잘못된 크기는 거부', () => {
    expect(() => fitVideoWithin(0, 720)).toThrow('Invalid video dimensions')
    expect(() => fitVideoWithin(Number.NaN, 720)).toThrow('Invalid video dimensions')
  })
})
