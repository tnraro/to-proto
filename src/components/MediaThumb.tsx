import type { MediaKind } from '../lib/media'
import { useMedia } from '../lib/useMedia'

interface Props {
  mediaId: string
  kind?: MediaKind | null
  missing?: boolean
  label?: string
  badge?: string
  selected?: boolean
  selectionMode?: boolean
  onOpen: () => void
  onToggle?: () => void
}

export function MediaThumb({
  mediaId,
  kind,
  missing = false,
  label,
  badge,
  selected = false,
  selectionMode = false,
  onOpen,
  onToggle,
}: Props) {
  const media = useMedia(missing ? undefined : mediaId)
  const actualKind = media?.kind ?? kind
  const alt = `${label ? `${label} ` : ''}${actualKind === 'video' ? '영상' : '사진'}`
  const onClick = selectionMode && onToggle ? onToggle : onOpen
  const ariaLabel = selectionMode
    ? `${label ? `${label} ` : ''}${selected ? '선택 해제' : '선택'}`
    : missing
      ? '파일 없음'
      : media
        ? `${alt} 열기`
        : '미디어 로딩 중'

  if (missing) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        aria-pressed={selectionMode ? selected : undefined}
        data-media-id={mediaId}
        className={`relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-gray-100 px-2 text-center text-xs text-gray-400 ${
          selected ? 'ring-2 ring-primary' : ''
        }`}
      >
        파일 없음
        {badge && <SourceBadge label={badge} />}
        {selectionMode && <SelectionMark selected={selected} />}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!selectionMode && !media}
      aria-label={ariaLabel}
      aria-pressed={selectionMode ? selected : undefined}
      data-media-id={mediaId}
      className={`relative block aspect-square w-full shrink-0 overflow-hidden rounded-lg bg-gray-100 disabled:cursor-wait ${
        selected ? 'ring-2 ring-primary' : ''
      }`}
    >
      {!media ? (
        <span className="absolute inset-0 animate-pulse bg-gray-200" aria-hidden="true" />
      ) : media.kind === 'image' ? (
        <img src={media.url} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <>
          {media.posterUrl ? (
            <img src={media.posterUrl} alt={`${alt} 썸네일`} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-gray-700 px-2 text-center text-[10px] text-white/70">
              {media.posterPending ? '썸네일 생성 중' : '썸네일 없음'}
            </span>
          )}
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center bg-black/15 text-white">
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8 drop-shadow">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </>
      )}
      {badge && <SourceBadge label={badge} />}
      {selectionMode && <SelectionMark selected={selected} />}
    </button>
  )
}

function SourceBadge({ label }: { label: string }) {
  return (
    <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white">
      {label}
    </span>
  )
}

function SelectionMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute left-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold ${
        selected ? 'border-primary bg-primary text-white' : 'border-white bg-black/35 text-transparent'
      }`}
    >
      ✓
    </span>
  )
}
