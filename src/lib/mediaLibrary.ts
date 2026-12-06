import type { Cat, Marker, VomitRecord } from '../types'
import type { MediaKind } from './media'

export type MediaSourceKind = 'record' | 'marker' | 'cat'

export interface MediaOwner {
  kind: MediaSourceKind
  id: string
  datetime?: string
  catIds: string[]
}

export interface MediaLibraryItem {
  mediaId: string
  /** Newest owner first; empty means the blob is not referenced anywhere */
  owners: MediaOwner[]
  datetime?: string
  mediaKind?: MediaKind | null
  size?: number
  missing: boolean
}

export type MediaSourceFilter = 'all' | MediaSourceKind | 'orphan'
export type MediaStateFilter = 'all' | 'missing'

export interface MediaFilters {
  source: MediaSourceFilter
  media: 'all' | MediaKind
  state: MediaStateFilter
}

export const EMPTY_MEDIA_FILTERS: MediaFilters = { source: 'all', media: 'all', state: 'all' }

export function buildMediaLibrary(
  records: VomitRecord[],
  markers: Marker[],
  cats: Cat[],
  photoKeys: string[],
  currentCatId: string | null,
): MediaLibraryItem[] {
  const byId = new Map<string, { owners: MediaOwner[]; ownerKeys: Set<string> }>()
  const addOwner = (mediaId: string, owner: MediaOwner) => {
    let entry = byId.get(mediaId)
    if (!entry) {
      entry = { owners: [], ownerKeys: new Set() }
      byId.set(mediaId, entry)
    }
    const ownerKey = `${owner.kind}:${owner.id}`
    if (entry.ownerKeys.has(ownerKey)) return
    entry.ownerKeys.add(ownerKey)
    entry.owners.push(owner)
  }

  for (const record of records) {
    if (currentCatId && record.catId !== currentCatId) continue
    for (const mediaId of record.photos) {
      addOwner(mediaId, { kind: 'record', id: record.id, datetime: record.datetime, catIds: [record.catId] })
    }
  }
  for (const marker of markers) {
    if (currentCatId && !marker.catIds.includes(currentCatId)) continue
    for (const mediaId of marker.photos) {
      addOwner(mediaId, { kind: 'marker', id: marker.id, datetime: marker.datetime, catIds: marker.catIds })
    }
  }
  for (const cat of cats) {
    if (!cat.photoId) continue
    if (currentCatId && cat.id !== currentCatId) continue
    addOwner(cat.photoId, { kind: 'cat', id: cat.id, catIds: [cat.id] })
  }
  if (!currentCatId) {
    for (const mediaId of photoKeys) {
      if (!byId.has(mediaId)) byId.set(mediaId, { owners: [], ownerKeys: new Set() })
    }
  }

  return [...byId.entries()]
    .map(([mediaId, { owners }]) => {
      const sortedOwners = [...owners].sort(compareOwners)
      return {
        mediaId,
        owners: sortedOwners,
        datetime: sortedOwners.find((owner) => owner.datetime)?.datetime,
        missing: false,
      }
    })
    .sort(compareItems)
}

function compareOwners(a: MediaOwner, b: MediaOwner): number {
  if (a.datetime && b.datetime) return b.datetime.localeCompare(a.datetime)
  if (a.datetime) return -1
  if (b.datetime) return 1
  return 0
}

function compareItems(a: MediaLibraryItem, b: MediaLibraryItem): number {
  if (a.datetime && b.datetime) return b.datetime.localeCompare(a.datetime)
  if (a.datetime) return -1
  if (b.datetime) return 1
  return a.mediaId.localeCompare(b.mediaId)
}

export function filterMediaLibrary(items: MediaLibraryItem[], filters: MediaFilters): MediaLibraryItem[] {
  return items.filter((item) => {
    if (filters.media !== 'all' && item.mediaKind !== filters.media) return false
    if (filters.state === 'missing' && !item.missing) return false
    if (filters.source === 'orphan') return item.owners.length === 0
    if (filters.source !== 'all') return item.owners.some((owner) => owner.kind === filters.source)
    return true
  })
}
