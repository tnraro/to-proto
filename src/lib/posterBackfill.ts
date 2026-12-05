import { getMediaKind } from './media'
import { getMediaEntry, putMediaPoster } from './storage'
import { generateVideoPoster } from './videoCompression'

const pending = new Map<string, Promise<Blob | undefined>>()

export async function ensureVideoPoster(id: string): Promise<Blob | undefined> {
  const existing = pending.get(id)
  if (existing) return existing
  const task = (async () => {
    const entry = await getMediaEntry(id)
    if (!entry || getMediaKind(entry.blob) !== 'video') return undefined
    if (entry.poster) return entry.poster
    const poster = await generateVideoPoster(id, entry.blob)
    return putMediaPoster(id, poster)
  })()
  pending.set(id, task)
  try {
    return await task
  } finally {
    pending.delete(id)
  }
}
