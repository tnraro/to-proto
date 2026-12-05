import { useMemo, useState } from 'react'
import type { Cat, Marker, MarkerType, VomitRecord } from '../types'
import { useMediaLibrary } from '../hooks/useMediaLibrary'
import {
  EMPTY_MEDIA_FILTERS,
  filterMediaLibrary,
  type MediaFilters,
  type MediaLibraryItem,
} from '../lib/mediaLibrary'
import { formatAbsoluteTime } from '../lib/dates'
import { Chip } from './ui/Chip'
import { FilterPanelShell, FilterSection } from './ui/FilterPanelShell'
import { MediaThumb } from './MediaThumb'
import { PhotoLightbox } from './PhotoLightbox'

const PAGE_SIZE = 24

interface Props {
  records: VomitRecord[]
  markers: Marker[]
  cats: Cat[]
  markerTypes: MarkerType[]
  currentCatId: string | null
}

export function MediaView({ records, markers, cats, markerTypes, currentCatId }: Props) {
  const { items, loading } = useMediaLibrary(records, markers, currentCatId)
  const [filters, setFilters] = useState<MediaFilters>({ ...EMPTY_MEDIA_FILTERS })
  const [page, setPage] = useState(1)
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const filtered = useMemo(() => filterMediaLibrary(items, filters), [items, filters])
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const viewerItem = viewerIndex === null ? undefined : pageItems[viewerIndex]

  const changeFilters = (next: MediaFilters) => {
    setFilters(next)
    setPage(1)
    setViewerIndex(null)
  }

  const details = pageItems.map((item) => mediaDetail(item, cats, markerTypes))
  const activeFilterCount = (filters.media === 'all' ? 0 : 1) + (filters.source === 'all' ? 0 : 1)

  return (
    <div data-testid="media-view" className="flex h-full flex-col">
      <FilterPanelShell
        activeCount={activeFilterCount}
        resultLabel={loading ? '…' : `${filtered.length}개`}
        onReset={() => changeFilters({ ...EMPTY_MEDIA_FILTERS })}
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
          {(
            [
              ['all', '전체'],
              ['record', '기록'],
              ['marker', '마커'],
            ] as const
          ).map(([value, label]) => (
            <Chip key={value} selected={filters.source === value} onClick={() => changeFilters({ ...filters, source: value })}>
              {label}
            </Chip>
          ))}
        </FilterSection>
      </FilterPanelShell>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {items.length === 0 ? (
          <p className="py-16 text-center text-sm text-gray-400">기록이나 마커에 사진·영상을 추가해 보세요</p>
        ) : loading ? (
          <p className="py-16 text-center text-sm text-gray-400">미디어 정보를 불러오는 중…</p>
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
                key={item.key}
                mediaId={item.mediaId}
                kind={item.mediaKind}
                missing={item.mediaKind === null}
                label={item.sourceKind === 'record' ? '기록' : '마커'}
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
              onClick={() => setPage((value) => Math.max(1, value - 1))}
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
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              disabled={safePage >= totalPages}
              className="min-h-10 rounded-full px-4 text-sm font-medium text-gray-600 hover:bg-gray-100 disabled:opacity-40"
            >
              다음 ›
            </button>
          </div>
        </div>
      )}

      {viewerItem && viewerIndex !== null && (
        <PhotoLightbox
          photoIds={pageItems.map((item) => item.mediaId)}
          initialIndex={viewerIndex}
          details={details}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  )
}

function mediaDetail(item: MediaLibraryItem, cats: Cat[], markerTypes: MarkerType[]) {
  const catNames = item.catIds.map((id) => cats.find((cat) => cat.id === id)?.name ?? '?').join(' · ')
  const title =
    item.sourceKind === 'record'
      ? '구토 기록'
      : `마커 · ${markerTypes.find((type) => type.id === item.markerTypeId)?.name ?? '알 수 없는 종류'}`
  return {
    title,
    subtitle: `${formatAbsoluteTime(item.datetime)} · ${catNames || '연관 고양이 없음'}`,
  }
}
