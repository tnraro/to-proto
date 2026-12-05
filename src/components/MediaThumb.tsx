import type { MediaKind } from '../lib/media'
import { useMedia } from '../lib/useMedia'

interface Props {
  mediaId: string
  kind?: MediaKind | null
  missing?: boolean
  label?: string
  onOpen: () => void
}

export function MediaThumb({ mediaId, kind, missing = false, label, onOpen }: Props) {
  const media = useMedia(missing ? undefined : mediaId)
  const actualKind = media?.kind ?? kind
  const alt = `${label ? `${label} ` : ''}${actualKind === 'video' ? '영상' : '사진'}`

  if (missing) {
    return (
      <div
        role="img"
        aria-label="파일 없음"
        className="flex aspect-square w-full items-center justify-center rounded-lg bg-gray-100 px-2 text-center text-xs text-gray-400"
      >
        파일 없음
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!media}
      aria-label={media ? `${alt} 열기` : '미디어 로딩 중'}
      data-media-id={mediaId}
      className="relative block aspect-square w-full shrink-0 overflow-hidden rounded-lg bg-gray-100 disabled:cursor-wait"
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
    </button>
  )
}
