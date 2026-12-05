import { getMediaKind } from '../lib/media'
import { useObjectUrl } from '../lib/useObjectUrl'

export function PhotoPreview({ blob, poster, onRemove }: { blob: Blob; poster?: Blob; onRemove: () => void }) {
  const src = useObjectUrl(blob)
  const posterSrc = useObjectUrl(poster)
  const kind = getMediaKind(blob)
  return (
    <div className="relative h-20 w-20">
      {src && kind === 'image' && <img src={src} alt="사진 미리보기" className="h-full w-full rounded-lg object-cover" />}
      {src && kind === 'video' && (
        <video
          src={src}
          poster={posterSrc}
          aria-label="영상 미리보기"
          muted
          playsInline
          preload="metadata"
          className="h-full w-full rounded-lg bg-black object-cover"
        />
      )}
      {!kind && (
        <div className="flex h-full w-full items-center justify-center rounded-lg bg-gray-100 px-2 text-center text-xs text-gray-500">
          지원하지 않는 파일
        </div>
      )}
      <button
        type="button"
        onClick={onRemove}
        className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-xs text-white"
        aria-label={kind === 'video' ? '영상 제거' : '사진 제거'}
      >
        ✕
      </button>
    </div>
  )
}
