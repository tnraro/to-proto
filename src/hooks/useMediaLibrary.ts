import { useEffect, useMemo, useState } from 'react'
import type { Marker, VomitRecord } from '../types'
import { buildMediaLibrary, type MediaLibraryItem } from '../lib/mediaLibrary'
import { getMediaKind, type MediaKind } from '../lib/media'
import { getPhoto } from '../lib/storage'

interface KindState {
  key: string
  kinds: Map<string, MediaKind | null>
}

export function useMediaLibrary(
  records: VomitRecord[],
  markers: Marker[],
  currentCatId: string | null,
): { items: MediaLibraryItem[]; loading: boolean } {
  const baseItems = useMemo(() => buildMediaLibrary(records, markers, currentCatId), [records, markers, currentCatId])
  const idsKey = useMemo(() => [...new Set(baseItems.map((item) => item.mediaId))].sort().join('\n'), [baseItems])
  const [state, setState] = useState<KindState>()

  useEffect(() => {
    let cancelled = false
    const ids = idsKey ? idsKey.split('\n') : []
    void Promise.all(
      ids.map(async (id): Promise<[string, MediaKind | null]> => {
        try {
          const blob = await getPhoto(id)
          return [id, blob ? getMediaKind(blob) : null]
        } catch {
          return [id, null]
        }
      }),
    ).then((entries) => {
      if (!cancelled) setState({ key: idsKey, kinds: new Map(entries) })
    })
    return () => {
      cancelled = true
    }
  }, [idsKey])

  const loading = idsKey.length > 0 && state?.key !== idsKey
  const items = useMemo(
    () =>
      baseItems.map((item) => ({
        ...item,
        mediaKind: loading ? undefined : (state?.kinds.get(item.mediaId) ?? null),
      })),
    [baseItems, loading, state],
  )
  return { items, loading }
}
