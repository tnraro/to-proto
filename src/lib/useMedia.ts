import { useEffect, useState } from 'react'
import { getPhoto } from './storage'
import { getMediaKind, type MediaKind } from './media'

export interface MediaValue {
  url: string
  kind: MediaKind
}

export function useMedia(id?: string): MediaValue | undefined {
  const [media, setMedia] = useState<MediaValue>()

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | undefined
    if (!id) return
    void (async () => {
      const blob = await getPhoto(id)
      const kind = blob ? getMediaKind(blob) : null
      if (!blob || !kind || cancelled) return
      objectUrl = URL.createObjectURL(blob)
      setMedia({ url: objectUrl, kind })
    })()
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])

  return id ? media : undefined
}
