export type MediaKind = 'image' | 'video'

export function getMediaKind(blob: Blob): MediaKind | null {
  if (blob.type.startsWith('image/')) return 'image'
  if (blob.type.startsWith('video/')) return 'video'
  return null
}

export function fitVideoWithin(width: number, height: number, maxSize = 1280): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 || maxSize < 2) {
    throw new Error('Invalid video dimensions')
  }
  const scale = Math.min(1, maxSize / Math.max(width, height))
  return {
    width: evenDimension(width * scale),
    height: evenDimension(height * scale),
  }
}

function evenDimension(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2)
}
