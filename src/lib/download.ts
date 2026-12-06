const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
}

export function mediaExtension(mime: string): string {
  const normalized = mime.split(';')[0]?.trim().toLowerCase() ?? ''
  if (normalized === 'application/octet-stream') return 'bin'
  const known = MIME_EXTENSIONS[normalized]
  if (known) return known
  return normalized.split('/')[1]?.replace(/[^a-z0-9]/g, '') || 'bin'
}

export function mediaDownloadName(blob: Blob, datetime: string | undefined, mediaId: string): string {
  const day = (datetime ?? new Date().toISOString()).slice(0, 10).replace(/-/g, '')
  return `media-${day}-${mediaId.slice(0, 8)}.${mediaExtension(blob.type)}`
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
