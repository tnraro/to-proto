import { useEffect, useMemo, useState } from 'react'
import type { Cat, Marker, VomitRecord } from '../types'
import { buildMediaLibrary, type MediaLibraryItem } from '../lib/mediaLibrary'
import { getMediaKind, type MediaKind } from '../lib/media'
import { getAllPhotoKeys, getMediaEntry } from '../lib/storage'

interface MediaInfo {
  exists: boolean
  kind: MediaKind | null
  size?: number
}

interface InfoState {
  key: string
  infos: Map<string, MediaInfo>
}

export function useMediaLibrary(
  records: VomitRecord[],
  markers: Marker[],
  cats: Cat[],
  currentCatId: string | null,
  version = 0,
): { items: MediaLibraryItem[]; loading: boolean } {
  const [photoKeys, setPhotoKeys] = useState<string[]>()
  useEffect(() => {
    let cancelled = false
    void getAllPhotoKeys()
      .then((keys) => {
        if (!cancelled) setPhotoKeys(keys)
      })
      .catch(() => {
        if (!cancelled) setPhotoKeys([])
      })
    return () => {
      cancelled = true
    }
  }, [records, markers, cats, version])

  const baseItems = useMemo(
    () => buildMediaLibrary(records, markers, cats, photoKeys ?? [], currentCatId),
    [records, markers, cats, photoKeys, currentCatId],
  )
  const idsKey = useMemo(() => [...new Set(baseItems.map((item) => item.mediaId))].sort().join('\n'), [baseItems])
  const [state, setState] = useState<InfoState>()

  useEffect(() => {
    let cancelled = false
    const ids = idsKey ? idsKey.split('\n') : []
    void Promise.all(
      ids.map(async (id): Promise<[string, MediaInfo]> => {
        try {
          const entry = await getMediaEntry(id)
          return [
            id,
            entry
              ? { exists: true, kind: getMediaKind(entry.blob), size: entry.blob.size }
              : { exists: false, kind: null },
          ]
        } catch {
          return [id, { exists: false, kind: null }]
        }
      }),
    ).then((entries) => {
      if (!cancelled) setState({ key: idsKey, infos: new Map(entries) })
    })
    return () => {
      cancelled = true
    }
  }, [idsKey])

  const loading = photoKeys === undefined || (idsKey.length > 0 && state?.key !== idsKey)
  const items = useMemo(
    () =>
      baseItems.map((item) => {
        const info = loading ? undefined : state?.infos.get(item.mediaId)
        return {
          ...item,
          mediaKind: loading ? undefined : (info?.kind ?? null),
          size: info?.size,
          missing: info ? !info.exists : false,
        }
      }),
    [baseItems, loading, state],
  )
  return { items, loading }
}
