import { Input, VideoSampleSink } from 'mediabunny'
import { fitVideoWithin } from './media'

export async function createVideoPoster(input: Input): Promise<Blob> {
  const track = await input.getPrimaryVideoTrack()
  if (!track) throw new Error('영상 트랙이 없습니다.')
  const [duration, firstTimestamp] = await Promise.all([input.getDurationFromMetadata(), track.getFirstTimestamp()])
  const timestamp =
    firstTimestamp + (duration !== null && Number.isFinite(duration) && duration > 0 ? Math.min(0.5, duration / 3) : 0)
  const sample = await new VideoSampleSink(track).getSample(timestamp)
  if (!sample) throw new Error('대표 프레임을 찾을 수 없습니다.')
  try {
    const { width, height } = fitVideoWithin(sample.displayWidth, sample.displayHeight, 480)
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('대표 프레임을 그릴 수 없습니다.')
    sample.draw(context, 0, 0, width, height)
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.75 })
  } finally {
    sample.close()
  }
}
