import { describe, expect, test } from 'bun:test'
import { formatBytes, getStorageUsage, isPersisted, requestPersistence } from './storageStats'

interface StubManager {
  estimate?: () => Promise<{ usage?: number; quota?: number }>
  persisted?: () => Promise<boolean>
  persist?: () => Promise<boolean>
}

function stubNavigator(manager: StubManager | null) {
  Object.defineProperty(globalThis, 'navigator', {
    value: manager ? { storage: manager } : {},
    configurable: true,
  })
}

describe('formatBytes', () => {
  test('keeps bytes as-is', () => {
    expect(formatBytes(512)).toBe('512 B')
  })

  test('formats KB with one decimal', () => {
    expect(formatBytes(8.4 * 1024)).toBe('8.4 KB')
  })

  test('formats MB with one decimal', () => {
    expect(formatBytes(1.25 * 1024 * 1024)).toBe('1.3 MB')
  })

  test('GB boundary: below 1 GB uses MB, at or above uses GB', () => {
    expect(formatBytes(1024 * 1024 * 1024 - 1)).toBe('1024.0 MB')
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1.0 GB')
    expect(formatBytes(10 * 1024 * 1024 * 1024)).toBe('10.0 GB')
  })
})

describe('storage manager helpers', () => {
  test('returns null in unsupported environments', async () => {
    stubNavigator(null)
    expect(await getStorageUsage()).toBeNull()
    expect(await isPersisted()).toBeNull()
    expect(await requestPersistence()).toBeNull()
  })

  test('returns usage/quota when estimate succeeds', async () => {
    stubNavigator({
      estimate: async () => ({ usage: 123456, quota: 52428800 }),
    })
    expect(await getStorageUsage()).toEqual({ usage: 123456, quota: 52428800 })
  })

  test('forwards persisted/persist results', async () => {
    stubNavigator({
      persisted: async () => true,
      persist: async () => false,
    })
    expect(await isPersisted()).toBe(true)
    expect(await requestPersistence()).toBe(false)
  })

  test('returns null when estimate fails', async () => {
    stubNavigator({
      estimate: async () => {
        throw new Error('denied')
      },
    })
    expect(await getStorageUsage()).toBeNull()
  })
})
