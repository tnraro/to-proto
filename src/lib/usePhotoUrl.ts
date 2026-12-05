import { useMedia } from './useMedia'

export function usePhotoUrl(photoId?: string): string | undefined {
  return useMedia(photoId)?.url
}
