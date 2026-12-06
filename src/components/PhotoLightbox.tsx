import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMedia } from '../lib/useMedia'

const SWIPE_THRESHOLD = 50

export interface MediaLightboxAction {
  label: string
  onClick: () => void
  danger?: boolean
  testId?: string
}

export interface MediaLightboxDetail {
  title: string
  subtitle?: string
  actions?: MediaLightboxAction[]
}

interface Props {
  photoIds: string[]
  initialIndex: number
  onClose: () => void
  details?: MediaLightboxDetail[]
  unavailableIds?: string[]
}

export function PhotoLightbox({ photoIds, initialIndex, onClose, details, unavailableIds }: Props) {
  const count = photoIds.length
  const [index, setIndex] = useState(initialIndex)
  const detail = details?.[index % count]
  const currentId = photoIds[index % count]
  const unavailable = unavailableIds?.includes(currentId) ?? false
  const media = useMedia(currentId)
  useMedia(photoIds[(index - 1 + count) % count])
  useMedia(photoIds[(index + 1) % count])

  const startRef = useRef<{ x: number } | null>(null)
  const lastPointerOnPadding = useRef(false)
  const suppressClick = useRef(false)

  const go = useCallback(
    (dir: number) => {
      setIndex((i) => (i + dir + count) % count)
    },
    [count],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, go])

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex touch-none flex-col items-center justify-center bg-black/90"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, video')) return
        startRef.current = { x: e.clientX }
        lastPointerOnPadding.current = e.target === e.currentTarget
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerUp={(e) => {
        const start = startRef.current
        if (!start) return
        startRef.current = null
        const dx = e.clientX - start.x
        if (Math.abs(dx) > SWIPE_THRESHOLD) {
          suppressClick.current = true
          go(dx < 0 ? 1 : -1)
        }
      }}
      onClick={(e) => {
        if (suppressClick.current) {
          suppressClick.current = false
          return
        }
        if (e.target === e.currentTarget && lastPointerOnPadding.current) {
          lastPointerOnPadding.current = false
          onClose()
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-label="미디어 보기"
    >
      <button
        onClick={onClose}
        className="fixed right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-xl text-white"
        aria-label="닫기"
      >
        ✕
      </button>

      <div className="mb-2 px-16 text-center">
        {detail && (
          <div className="mb-1">
            <p className="text-sm font-medium text-white">{detail.title}</p>
            {detail.subtitle && <p className="mt-0.5 text-xs text-white/60">{detail.subtitle}</p>}
            {detail.actions && detail.actions.length > 0 && (
              <div className="mt-2 flex flex-wrap justify-center gap-2">
                {detail.actions.map((action, actionIndex) => (
                  <button
                    key={`${action.label}-${actionIndex}`}
                    type="button"
                    onClick={action.onClick}
                    data-testid={action.testId}
                    className={`min-h-8 rounded-full px-3 text-xs font-medium ${
                      action.danger
                        ? 'bg-red-600/80 text-white hover:bg-red-600'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <span className="text-sm text-white/70">
          {index + 1} / {count}
        </span>
      </div>

      <div className="relative flex w-full flex-1 items-center justify-center px-4 pb-4">
        <button
          onClick={() => go(-1)}
          className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-xl text-white hover:bg-black/60"
          aria-label="이전 미디어"
        >
          ◀
        </button>
        {unavailable ? (
          <span className="text-sm text-white/60">파일 없음</span>
        ) : media?.kind === 'image' ? (
          <img
            src={media.url}
            alt="미디어 확대"
            className="max-h-full max-w-[calc(100%-6rem)] rounded-lg object-contain"
          />
        ) : media?.kind === 'video' ? (
          <video
            key={photoIds[index % count]}
            src={media.url}
            poster={media.posterUrl}
            aria-label="기록 영상 재생"
            controls
            playsInline
            preload="metadata"
            className="max-h-full max-w-[calc(100%-6rem)] rounded-lg"
          />
        ) : (
          <span className="text-sm text-white/50">로딩 중...</span>
        )}
        <button
          onClick={() => go(1)}
          className="absolute right-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-xl text-white hover:bg-black/60"
          aria-label="다음 미디어"
        >
          ▶
        </button>
      </div>

      {count > 1 && (
        <div className="mb-4 flex gap-1.5">
          {photoIds.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full ${i === index ? 'w-4 bg-white' : 'w-1.5 bg-white/30'}`}
            />
          ))}
        </div>
      )}
    </div>,
    document.body,
  )
}
