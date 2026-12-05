import { useState } from 'react'
import { useMedia } from '../lib/useMedia'
import { PhotoLightbox } from './PhotoLightbox'

interface Props {
  photos: string[]
  index: number
}

export function PhotoThumb({ photos, index }: Props) {
  const media = useMedia(photos[index])
  const [open, setOpen] = useState(false)

  if (!media) return null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative block w-full shrink-0"
        aria-label={media.kind === 'video' ? '기록 영상 열기' : '기록 사진 열기'}
      >
        {media.kind === 'image' ? (
          <img src={media.url} alt="기록 사진" className="aspect-square w-full rounded-lg object-cover" />
        ) : (
          <>
            <video
              src={media.url}
              aria-label="기록 영상"
              muted
              playsInline
              preload="metadata"
              className="aspect-square w-full rounded-lg bg-black object-cover"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/15 text-white"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-8 w-8 drop-shadow">
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </>
        )}
      </button>
      {open && <PhotoLightbox photoIds={photos} initialIndex={index} onClose={() => setOpen(false)} />}
    </>
  )
}
