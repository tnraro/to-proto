import { getMediaEntry } from './storage'
import { getMediaKind } from './media'
import { ensureVideoPoster } from './posterBackfill'

export interface PhotoItem {
  key: string
  /** Existing photo id (undefined for newly added photos) */
  id?: string
  blob: Blob
  poster?: Blob
  status?: 'ready' | 'processing' | 'error'
  progress?: number
  error?: string
}

export async function loadPhotoItems(ids: string[]): Promise<PhotoItem[]> {
  const items: PhotoItem[] = []
  for (const id of ids) {
    const entry = await getMediaEntry(id)
    if (!entry) continue
    let poster = entry.poster
    if (!poster && getMediaKind(entry.blob) === 'video') {
      try {
        poster = await ensureVideoPoster(id)
      } catch {
        // The form can still play the video when poster generation fails.
      }
    }
    items.push({ key: id, id, blob: entry.blob, poster })
  }
  return items
}
