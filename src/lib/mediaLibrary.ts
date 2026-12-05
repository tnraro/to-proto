import type { Marker, VomitRecord } from '../types'
import type { MediaKind } from './media'

export type MediaSourceKind = 'record' | 'marker'

export interface MediaLibraryItem {
  key: string
  mediaId: string
  sourceKind: MediaSourceKind
  sourceId: string
  datetime: string
  catIds: string[]
  attachmentIndex: number
  memo?: string
  markerTypeId?: string
  mediaKind?: MediaKind | null
}

export interface MediaFilters {
  source: 'all' | MediaSourceKind
  media: 'all' | MediaKind
}

export const EMPTY_MEDIA_FILTERS: MediaFilters = { source: 'all', media: 'all' }

export function buildMediaLibrary(
  records: VomitRecord[],
  markers: Marker[],
  currentCatId: string | null,
): MediaLibraryItem[] {
  const items: MediaLibraryItem[] = []
  for (const record of records) {
    if (currentCatId && record.catId !== currentCatId) continue
    items.push(
      ...record.photos.map((mediaId, attachmentIndex) => ({
        key: `record:${record.id}:${mediaId}:${attachmentIndex}`,
        mediaId,
        sourceKind: 'record' as const,
        sourceId: record.id,
        datetime: record.datetime,
        catIds: [record.catId],
        attachmentIndex,
        memo: record.memo,
      })),
    )
  }
  for (const marker of markers) {
    if (currentCatId && !marker.catIds.includes(currentCatId)) continue
    items.push(
      ...marker.photos.map((mediaId, attachmentIndex) => ({
        key: `marker:${marker.id}:${mediaId}:${attachmentIndex}`,
        mediaId,
        sourceKind: 'marker' as const,
        sourceId: marker.id,
        datetime: marker.datetime,
        catIds: marker.catIds,
        attachmentIndex,
        memo: marker.memo,
        markerTypeId: marker.typeId,
      })),
    )
  }
  return items.sort((a, b) => b.datetime.localeCompare(a.datetime))
}

export function filterMediaLibrary(items: MediaLibraryItem[], filters: MediaFilters): MediaLibraryItem[] {
  return items.filter(
    (item) =>
      (filters.source === 'all' || item.sourceKind === filters.source) &&
      (filters.media === 'all' || item.mediaKind === filters.media),
  )
}
