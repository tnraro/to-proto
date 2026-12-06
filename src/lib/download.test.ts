import { describe, expect, test } from 'bun:test'
import { mediaDownloadName, mediaExtension } from './download'

describe('mediaExtension', () => {
  test('maps known image and video mime types', () => {
    expect(mediaExtension('image/jpeg')).toBe('jpg')
    expect(mediaExtension('image/png')).toBe('png')
    expect(mediaExtension('video/webm')).toBe('webm')
    expect(mediaExtension('video/quicktime')).toBe('mov')
  })

  test('ignores parameters and casing', () => {
    expect(mediaExtension('IMAGE/JPEG; charset=binary')).toBe('jpg')
  })

  test('falls back to the subtype, then bin', () => {
    expect(mediaExtension('image/x-icon')).toBe('xicon')
    expect(mediaExtension('application/octet-stream')).toBe('bin')
    expect(mediaExtension('')).toBe('bin')
  })
})

describe('mediaDownloadName', () => {
  test('uses the owner date and a short media id', () => {
    const name = mediaDownloadName(new Blob(['x'], { type: 'video/webm' }), '2026-08-01T10:00:00.000Z', 'abcdef12-3456')
    expect(name).toBe('media-20260801-abcdef12.webm')
  })

  test('falls back to today when the media has no date', () => {
    expect(mediaDownloadName(new Blob(['x'], { type: 'image/png' }), undefined, '12345678-0000')).toMatch(
      /^media-\d{8}-12345678\.png$/,
    )
  })
})
