import { useEffect, useState } from 'react'
import { getMediaEntry } from './storage'
import { getMediaKind, type MediaKind } from './media'
import { ensureVideoPoster } from './posterBackfill'

export interface MediaValue {
  url: string
  kind: MediaKind
  posterUrl?: string
  posterPending?: boolean
  posterFailed?: boolean
}

export function useMedia(id?: string): MediaValue | undefined {
  const [media, setMedia] = useState<MediaValue>()

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | undefined
    let posterObjectUrl: string | undefined
    if (!id) return
    void (async () => {
      const entry = await getMediaEntry(id)
      const kind = entry ? getMediaKind(entry.blob) : null
      if (!entry || !kind || cancelled) return
      objectUrl = URL.createObjectURL(entry.blob)
      if (entry.poster) {
        posterObjectUrl = URL.createObjectURL(entry.poster)
        setMedia({ url: objectUrl, kind, posterUrl: posterObjectUrl })
        return
      }
      setMedia({ url: objectUrl, kind, posterPending: kind === 'video' })
      if (kind !== 'video') return
      try {
        const poster = await ensureVideoPoster(id)
        if (cancelled) return
        if (!poster) {
          setMedia({ url: objectUrl, kind, posterFailed: true })
          return
        }
        posterObjectUrl = URL.createObjectURL(poster)
        setMedia({ url: objectUrl, kind, posterUrl: posterObjectUrl })
      } catch {
        if (!cancelled) setMedia({ url: objectUrl, kind, posterFailed: true })
      }
    })()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
      if (posterObjectUrl) URL.revokeObjectURL(posterObjectUrl)
    }
  }, [id])

  return id ? media : undefined
}
