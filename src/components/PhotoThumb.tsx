import { useState } from 'react'
import { MediaThumb } from './MediaThumb'
import { PhotoLightbox } from './PhotoLightbox'

interface Props {
  photos: string[]
  index: number
}

export function PhotoThumb({ photos, index }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <MediaThumb mediaId={photos[index]} label="기록" onOpen={() => setOpen(true)} />
      {open && <PhotoLightbox photoIds={photos} initialIndex={index} onClose={() => setOpen(false)} />}
    </>
  )
}
