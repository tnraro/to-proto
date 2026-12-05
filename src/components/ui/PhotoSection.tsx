import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { usePhotoReorder } from '../../hooks/usePhotoReorder'
import { uid } from '../../lib/storage'
import { getMediaKind } from '../../lib/media'
import { cancelVideoCompression, compressVideo } from '../../lib/videoCompression'
import type { PhotoItem } from '../../lib/photos'
import { PhotoPreview } from '../PhotoPreview'

interface Props {
  items: PhotoItem[]
  onChange: Dispatch<SetStateAction<PhotoItem[]>>
}

export function PhotoSection({ items, onChange }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const activeVideos = useRef(new Set<string>())

  useEffect(() => {
    const active = activeVideos.current
    return () => {
      for (const key of active) cancelVideoCompression(key)
    }
  }, [])

  const updateItem = (key: string, patch: Partial<PhotoItem>) => {
    onChange((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)))
  }

  const convert = (item: PhotoItem) => {
    activeVideos.current.add(item.key)
    void compressVideo(item.key, item.blob, (progress) => {
      const rounded = Math.round(progress * 100) / 100
      onChange((prev) => {
        let changed = false
        const next = prev.map((current) => {
          if (current.key !== item.key || current.progress === rounded) return current
          changed = true
          return { ...current, progress: rounded }
        })
        return changed ? next : prev
      })
    })
      .then(({ blob, poster }) => {
        activeVideos.current.delete(item.key)
        updateItem(item.key, { blob, poster, status: 'ready', progress: 1, error: undefined })
      })
      .catch((error: unknown) => {
        activeVideos.current.delete(item.key)
        if (error instanceof Error && error.name === 'AbortError') return
        updateItem(item.key, {
          status: 'error',
          error: error instanceof Error ? error.message : '영상을 변환할 수 없습니다.',
        })
      })
  }

  const onFiles = (files: FileList | null) => {
    if (!files) return
    const added = Array.from(files).map((blob): PhotoItem => {
      const kind = getMediaKind(blob)
      return {
        key: uid(),
        blob,
        status: kind === 'video' ? 'processing' : kind === 'image' ? 'ready' : 'error',
        progress: kind === 'video' ? 0 : undefined,
        error: kind === null ? '사진 또는 영상 파일만 추가할 수 있습니다.' : undefined,
      }
    })
    if (added.length === 0) return
    onChange((prev) => [...prev, ...added])
    for (const item of added) {
      if (getMediaKind(item.blob) === 'video') convert(item)
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const removePhoto = (key: string) => {
    if (activeVideos.current.has(key)) {
      cancelVideoCompression(key)
      activeVideos.current.delete(key)
    }
    onChange((prev) => prev.filter((p) => p.key !== key))
  }

  const reorderPhoto = useCallback(
    (fromKey: string, toKey: string) => {
      onChange((prev) => {
        const from = prev.findIndex((p) => p.key === fromKey)
        const to = prev.findIndex((p) => p.key === toKey)
        if (from < 0 || to < 0 || from === to) return prev
        const next = [...prev]
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        return next
      })
    },
    [onChange],
  )
  const { dragKey, onThumbPointerDown } = usePhotoReorder(reorderPhoto)
  const error = items.find((item) => item.status === 'error')?.error

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {items.map((p) => (
          <div
            key={p.key}
            data-photo-key={p.key}
            data-media-status={p.status ?? 'ready'}
            onPointerDown={(e) => onThumbPointerDown(e, p.key)}
            className={`relative touch-none select-none rounded-lg ${
              dragKey === p.key ? 'opacity-70 ring-2 ring-primary' : ''
            }`}
          >
            <PhotoPreview blob={p.blob} poster={p.poster} onRemove={() => removePhoto(p.key)} />
            {p.status === 'processing' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg bg-black/60 text-xs font-medium text-white">
                변환 {Math.round((p.progress ?? 0) * 100)}%
              </div>
            )}
            {p.status === 'error' && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-red-600/90 px-1 py-0.5 text-center text-[10px] text-white">
                변환 실패
              </div>
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0.5 right-0.5 z-10 flex h-6 w-6 items-center justify-center rounded-md bg-black/45 text-white"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
                <circle cx="9" cy="6" r="1.4" />
                <circle cx="15" cy="6" r="1.4" />
                <circle cx="9" cy="12" r="1.4" />
                <circle cx="15" cy="12" r="1.4" />
                <circle cx="9" cy="18" r="1.4" />
                <circle cx="15" cy="18" r="1.4" />
              </svg>
            </div>
          </div>
        ))}
        <button
          type="button"
          aria-label="사진·영상 추가"
          onClick={() => fileRef.current?.click()}
          className="flex h-20 w-20 items-center justify-center rounded-lg border-2 border-dashed border-gray-300 text-2xl text-gray-400 hover:border-emerald-400 hover:text-emerald-500"
        >
          +
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}
      <input
        ref={fileRef}
        data-testid="photo-input"
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => onFiles(e.target.files)}
      />
    </>
  )
}
