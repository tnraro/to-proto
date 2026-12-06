import { useMemo, useState } from 'react'
import type { Cat, Marker, MarkerType, VomitRecord } from '../types'
import { useMediaLibrary } from '../hooks/useMediaLibrary'
import {
  EMPTY_MEDIA_FILTERS,
  filterMediaLibrary,
  type MediaFilters,
  type MediaLibraryItem,
  type MediaOwner,
  type MediaSourceFilter,
  type MediaStateFilter,
} from '../lib/mediaLibrary'
import { formatAbsoluteTime } from '../lib/dates'
import { downloadBlob, mediaDownloadName } from '../lib/download'
import { formatBytes } from '../lib/storageStats'
import { getMediaEntry } from '../lib/storage'
import { Chip } from './ui/Chip'
import { FilterPanelShell, FilterSection } from './ui/FilterPanelShell'
import { MediaThumb } from './MediaThumb'
import { PhotoLightbox, type MediaLightboxDetail } from './PhotoLightbox'

const PAGE_SIZE = 24

const SOURCE_OPTIONS: { value: MediaSourceFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'record', label: '기록' },
  { value: 'marker', label: '마커' },
  { value: 'cat', label: '고양이' },
  { value: 'orphan', label: '연결 없음' },
]

const STATE_OPTIONS: { value: MediaStateFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'missing', label: '파일 없음' },
]

interface Props {
  records: VomitRecord[]
  markers: Marker[]
  cats: Cat[]
  markerTypes: MarkerType[]
  currentCatId: string | null
  deleteMedia: (ids: string[]) => Promise<void>
  onOpenRecord: (record: VomitRecord) => void
  onOpenMarker: (marker: Marker) => void
  onOpenCat: (catId: string) => void
}

export function MediaView({
  records,
  markers,
  cats,
  markerTypes,
  currentCatId,
  deleteMedia,
  onOpenRecord,
  onOpenMarker,
  onOpenCat,
}: Props) {
  const [filters, setFilters] = useState<MediaFilters>({ ...EMPTY_MEDIA_FILTERS })
  const [page, setPage] = useState(1)
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const [selectionMode, setSelectionMode] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [reloadKey, setReloadKey] = useState(0)
  const { items, loading } = useMediaLibrary(records, markers, cats, currentCatId, reloadKey)
  const filtered = useMemo(() => filterMediaLibrary(items, filters), [items, filters])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const viewerItem = viewerIndex === null ? undefined : pageItems[viewerIndex]
  const orphanCount = items.filter((item) => item.owners.length === 0).length
  const missingCount = items.filter((item) => item.missing).length
  const activeFilterCount =
    (filters.media === 'all' ? 0 : 1) +
    (filters.source === 'all' ? 0 : 1) +
    (filters.state === 'all' ? 0 : 1)
  const allPageSelected = pageItems.length > 0 && pageItems.every((item) => selected.has(item.mediaId))

  const changeFilters = (next: MediaFilters) => {
    setFilters(next)
    setPage(1)
    setViewerIndex(null)
    setSelected(new Set())
  }

  const changePage = (next: number) => {
    setPage(next)
    setViewerIndex(null)
    setSelected(new Set())
  }

  const toggleSelectionMode = () => {
    setSelectionMode((active) => !active)
    setSelected(new Set())
  }

  const toggleSelected = (mediaId: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(mediaId)) next.delete(mediaId)
      else next.add(mediaId)
      return next
    })
  }

  const selectPage = () => {
    const pageIds = pageItems.map((item) => item.mediaId)
    setSelected((prev) => {
      const next = new Set(prev)
      for (const id of pageIds) {
        if (allPageSelected) next.delete(id)
        else next.add(id)
      }
      return next
    })
  }

  const deleteMediaItems = async (mediaIds: string[]) => {
    if (mediaIds.length === 0) return
    const targetIds = new Set(mediaIds)
    const targets = items.filter((item) => targetIds.has(item.mediaId))
    if (targets.length === 0) return
    const allMissing = targets.every((item) => item.missing)
    const message = allMissing
      ? `파일이 없는 참조 ${targets.length}개를 정리할까요? 기록·마커는 유지됩니다.`
      : targets.length === 1
        ? '이 미디어를 삭제할까요? 기록·마커·고양이는 유지되고 미디어만 삭제됩니다.'
        : `선택한 미디어 ${targets.length}개를 삭제할까요? 기록·마커·고양이는 유지되고 미디어만 삭제됩니다.`
    if (!confirm(message)) return
    try {
      await deleteMedia(mediaIds)
      setReloadKey((value) => value + 1)
      setViewerIndex(null)
      setSelected(new Set())
      setSelectionMode(false)
    } catch {
      alert('미디어를 삭제하지 못했습니다.')
    }
  }

  const openOwner = (owner: MediaOwner | undefined) => {
    if (!owner) return
    if (owner.kind === 'record') {
      const record = records.find((item) => item.id === owner.id)
      if (!record) return
      setViewerIndex(null)
      onOpenRecord(record)
      return
    }
    if (owner.kind === 'marker') {
      const marker = markers.find((item) => item.id === owner.id)
      if (!marker) return
      setViewerIndex(null)
      onOpenMarker(marker)
      return
    }
    setViewerIndex(null)
    onOpenCat(owner.id)
  }

  const downloadItem = (item: MediaLibraryItem) => {
    void (async () => {
      const entry = await getMediaEntry(item.mediaId)
      if (!entry) return
      downloadBlob(entry.blob, mediaDownloadName(entry.blob, item.datetime, item.mediaId))
    })()
  }

  const details = pageItems.map((item) =>
    mediaDetail(item, cats, markers, markerTypes, {
      onDownload: () => downloadItem(item),
      onOpenOwner: () => openOwner(item.owners[0]),
      onDelete: () => void deleteMediaItems([item.mediaId]),
    }),
  )

  return (
    <div data-testid="media-view" className="flex h-full flex-col">
      <FilterPanelShell
        activeCount={activeFilterCount}
        resultLabel={loading ? '…' : `${filtered.length}개`}
        onReset={() => changeFilters({ ...EMPTY_MEDIA_FILTERS })}
        action={
          items.length > 0 ? (
            <button
              type="button"
              data-testid="media-select-toggle"
              aria-pressed={selectionMode}
              onClick={toggleSelectionMode}
              className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-medium ${
                selectionMode ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {selectionMode ? '선택 취소' : '선택'}
            </button>
          ) : undefined
        }
      >
        <FilterSection label="파일 종류" groupLabel="파일 종류 필터">
          {(
            [
              ['all', '전체'],
              ['image', '사진'],
              ['video', '영상'],
            ] as const
          ).map(([value, label]) => (
            <Chip key={value} selected={filters.media === value} onClick={() => changeFilters({ ...filters, media: value })}>
              {label}
            </Chip>
          ))}
        </FilterSection>
        <FilterSection label="출처" groupLabel="출처 필터">
          {SOURCE_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              selected={filters.source === option.value}
              onClick={() => changeFilters({ ...filters, source: option.value })}
            >
              {option.label}
            </Chip>
          ))}
        </FilterSection>
        <FilterSection label="상태" groupLabel="상태 필터">
          {STATE_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              selected={filters.state === option.value}
              onClick={() => changeFilters({ ...filters, state: option.value })}
            >
              {option.label}
            </Chip>
          ))}
        </FilterSection>
      </FilterPanelShell>

      {!loading && (orphanCount > 0 || missingCount > 0) && (
        <div
          data-testid="media-summary"
          className="shrink-0 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-700"
        >
          {orphanCount > 0 && `연결 없음 ${orphanCount}개`}
          {orphanCount > 0 && missingCount > 0 && ' · '}
          {missingCount > 0 && `파일 없음 ${missingCount}개`}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {loading ? (
          <p className="py-16 text-center text-sm text-gray-400">미디어 정보를 불러오는 중…</p>
        ) : items.length === 0 ? (
          <p className="py-16 text-center text-sm text-gray-400">
            {currentCatId ? '이 고양이의 사진이나 영상이 없습니다' : '기록·마커·고양이 프로필에 사진이나 영상을 추가해 보세요'}
          </p>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-gray-400">조건에 맞는 미디어가 없습니다</p>
            <button
              type="button"
              onClick={() => changeFilters({ ...EMPTY_MEDIA_FILTERS })}
              className="mt-3 min-h-9 rounded-lg border border-gray-300 px-4 text-sm text-gray-500 hover:bg-gray-50"
            >
              필터 초기화
            </button>
          </div>
        ) : (
          <div data-testid="media-grid" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {pageItems.map((item, index) => (
              <MediaThumb
                key={item.mediaId}
                mediaId={item.mediaId}
                kind={item.mediaKind}
                missing={item.missing}
                label={sourceLabel(item)}
                badge={sourceLabel(item)}
                selected={selected.has(item.mediaId)}
                selectionMode={selectionMode}
                onToggle={() => toggleSelected(item.mediaId)}
                onOpen={() => setViewerIndex(index)}
              />
            ))}
          </div>
        )}
      </div>

      {filtered.length > PAGE_SIZE && (
        <div className="shrink-0 border-t border-gray-200 bg-white py-2">
          <div className="flex items-center justify-center gap-1">
            <button
              type="button"
              onClick={() => changePage(Math.max(1, safePage - 1))}
              disabled={safePage <= 1}
              className="min-h-10 rounded-full px-4 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40"
            >
              ‹ 이전
            </button>
            <span className="min-w-16 text-center text-sm text-gray-500">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => changePage(Math.min(totalPages, safePage + 1))}
              disabled={safePage >= totalPages}
              className="min-h-10 rounded-full px-4 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40"
            >
              다음 ›
            </button>
          </div>
        </div>
      )}

      {selectionMode && (
        <div className="shrink-0 border-t border-gray-200 bg-white px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-gray-600">{selected.size}개 선택</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={selectPage}
                className="min-h-9 rounded-lg px-3 text-sm text-gray-600 hover:bg-gray-100"
              >
                {allPageSelected ? '페이지 해제' : '페이지 전체'}
              </button>
              <button
                type="button"
                onClick={() => void deleteMediaItems([...selected])}
                disabled={selected.size === 0}
                className="min-h-9 rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}

      {viewerItem && viewerIndex !== null && (
        <PhotoLightbox
          photoIds={pageItems.map((item) => item.mediaId)}
          initialIndex={viewerIndex}
          details={details}
          unavailableIds={pageItems.filter((item) => item.missing).map((item) => item.mediaId)}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  )
}

interface DetailHandlers {
  onDownload: () => void
  onOpenOwner: () => void
  onDelete: () => void
}

function sourceLabel(item: MediaLibraryItem): string {
  if (item.owners.length === 0) return '연결 없음'
  const kinds = new Set(item.owners.map((owner) => owner.kind))
  if (kinds.size > 1) return '여러 출처'
  if (kinds.has('record')) return '기록'
  if (kinds.has('marker')) return '마커'
  return '고양이'
}

function mediaDetail(
  item: MediaLibraryItem,
  cats: Cat[],
  markers: Marker[],
  markerTypes: MarkerType[],
  handlers: DetailHandlers,
): MediaLightboxDetail {
  const primary = item.owners[0]
  const title = detailTitle(item, cats, markers, markerTypes)
  const parts: string[] = []
  if (item.datetime) parts.push(formatAbsoluteTime(item.datetime))
  else if (primary?.kind === 'cat') parts.push('프로필 사진')
  else parts.push('연결된 기록·마커 없음')
  const catNames = [...new Set(item.owners.flatMap((owner) => owner.catIds))]
    .map((id) => cats.find((cat) => cat.id === id)?.name)
    .filter((name): name is string => Boolean(name))
  if (catNames.length > 0) parts.push(catNames.join(' · '))
  if (item.owners.length > 1) parts.push(`외 ${item.owners.length - 1}곳`)
  if (item.size !== undefined) parts.push(formatBytes(item.size))
  if (item.missing) parts.push('파일 없음')

  const actions: NonNullable<MediaLightboxDetail['actions']> = []
  if (item.missing) {
    actions.push({ label: '참조 정리', onClick: handlers.onDelete, danger: true, testId: 'media-clean-ref' })
  } else {
    actions.push({ label: '다운로드', onClick: handlers.onDownload, testId: 'media-download' })
    if (item.owners.length > 0) {
      actions.push({
        label: primary?.kind === 'cat' ? '설정 열기' : primary?.kind === 'marker' ? '마커 수정' : '기록 수정',
        onClick: handlers.onOpenOwner,
        testId: 'media-open-owner',
      })
    }
    actions.push({ label: '삭제', onClick: handlers.onDelete, danger: true, testId: 'media-delete' })
  }
  return { title, subtitle: parts.join(' · '), actions }
}

function detailTitle(item: MediaLibraryItem, cats: Cat[], markers: Marker[], markerTypes: MarkerType[]): string {
  const primary = item.owners[0]
  if (!primary) return '연결되지 않은 미디어'
  if (primary.kind === 'record') return '구토 기록'
  if (primary.kind === 'marker') {
    const marker = markers.find((item) => item.id === primary.id)
    const typeName = marker ? markerTypes.find((type) => type.id === marker.typeId)?.name : undefined
    return typeName ? `마커 · ${typeName}` : '마커'
  }
  const cat = cats.find((item) => item.id === primary.id)
  return cat ? `고양이 · ${cat.name}` : '고양이'
}
