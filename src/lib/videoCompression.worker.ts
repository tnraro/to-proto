import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  Quality,
  canEncodeAudio,
} from 'mediabunny'
import { registerAacEncoder } from '@mediabunny/aac-encoder'
import { fitVideoWithin } from './media'
import { createVideoPoster } from './videoPoster'

interface CompressRequest {
  type: 'compress'
  id: string
  blob: Blob
}

interface PosterRequest {
  type: 'poster'
  id: string
  blob: Blob
}

interface CancelRequest {
  type: 'cancel'
  id: string
}

type WorkerRequest = CompressRequest | PosterRequest | CancelRequest

type WorkerResponse =
  | { type: 'progress'; id: string; progress: number }
  | { type: 'done'; id: string; blob?: Blob; poster: Blob }
  | { type: 'error'; id: string; name: string; message: string }

const scope = self as unknown as { postMessage: (message: WorkerResponse) => void }
let current: { id: string; conversion: Conversion | null } | null = null
const cancelled = new Set<string>()
let aacReady: Promise<void> | null = null

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  if (message.type === 'cancel') {
    cancelled.add(message.id)
    if (current?.id === message.id) void current.conversion?.cancel()
    return
  }
  if (message.type === 'poster') {
    void generatePoster(message)
    return
  }
  void compress(message)
}

async function compress(request: CompressRequest): Promise<void> {
  current = { id: request.id, conversion: null }
  let input: Input | null = null
  let outputInput: Input | null = null
  try {
    if (cancelled.has(request.id)) throw abortError()
    await ensureAacEncoder()
    const target = new BufferTarget()
    input = new Input({ source: new BlobSource(request.blob), formats: ALL_FORMATS })
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target })
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      showWarnings: false,
      video: async (track) => {
        const [width, height] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()])
        const size = fitVideoWithin(width, height)
        return {
          ...size,
          fit: 'fill',
          frameRate: 30,
          codec: 'avc',
          quality: new Quality({ bitrate: 1_200_000 }),
          forceTranscode: true,
          hardwareAcceleration: 'no-preference',
        }
      },
      audio: {
        codec: 'aac',
        numberOfChannels: 1,
        sampleRate: 48_000,
        quality: new Quality({ bitrate: 64_000 }),
        forceTranscode: true,
      },
      tags: {},
    })
    current.conversion = conversion
    if (cancelled.has(request.id)) {
      await conversion.cancel()
      throw abortError()
    }
    if (!conversion.isValid || conversion.discardedTracks.length > 0) {
      throw new Error('이 브라우저에서는 영상의 형식이나 오디오를 변환할 수 없습니다.')
    }
    conversion.onProgress = (progress) => {
      scope.postMessage({ type: 'progress', id: request.id, progress: Math.max(0, Math.min(0.99, progress)) })
    }
    await conversion.execute()
    if (!target.buffer || target.buffer.byteLength === 0) throw new Error('변환된 영상이 비어 있습니다.')
    const converted = new Blob([target.buffer], { type: 'video/mp4' })
    outputInput = new Input({ source: new BlobSource(converted), formats: ALL_FORMATS })
    const videoTrack = await outputInput.getPrimaryVideoTrack()
    if (!videoTrack || !(await videoTrack.canDecode())) {
      throw new Error('변환된 영상을 재생할 수 없습니다.')
    }
    const poster = await createVideoPoster(outputInput)
    if (cancelled.has(request.id)) throw abortError()
    scope.postMessage({ type: 'done', id: request.id, blob: converted, poster })
  } catch (error) {
    if (!cancelled.has(request.id)) console.error('Video conversion failed', error instanceof Error ? error.stack : error)
    const cancelledError = cancelled.has(request.id) || (error instanceof Error && error.name === 'AbortError')
    scope.postMessage({
      type: 'error',
      id: request.id,
      name: cancelledError ? 'AbortError' : error instanceof Error ? error.name : 'Error',
      message: cancelledError
        ? '영상 변환을 취소했습니다.'
        : error instanceof Error
          ? error.message
          : '영상을 변환할 수 없습니다.',
    })
  } finally {
    if (current?.conversion) await current.conversion.cancel().catch(() => {})
    current = null
    cancelled.delete(request.id)
    input?.dispose()
    outputInput?.dispose()
  }
}

async function generatePoster(request: PosterRequest): Promise<void> {
  current = { id: request.id, conversion: null }
  let input: Input | null = null
  try {
    if (cancelled.has(request.id)) throw abortError()
    input = new Input({ source: new BlobSource(request.blob), formats: ALL_FORMATS })
    const poster = await createVideoPoster(input)
    if (cancelled.has(request.id)) throw abortError()
    scope.postMessage({ type: 'done', id: request.id, poster })
  } catch (error) {
    const cancelledError = cancelled.has(request.id) || (error instanceof Error && error.name === 'AbortError')
    scope.postMessage({
      type: 'error',
      id: request.id,
      name: cancelledError ? 'AbortError' : error instanceof Error ? error.name : 'Error',
      message: cancelledError
        ? '대표 프레임 생성을 취소했습니다.'
        : error instanceof Error
          ? error.message
          : '대표 프레임을 생성할 수 없습니다.',
    })
  } finally {
    current = null
    cancelled.delete(request.id)
    input?.dispose()
  }
}

function ensureAacEncoder(): Promise<void> {
  if (!aacReady) {
    aacReady = (async () => {
      const supported = await canEncodeAudio('aac', {
        numberOfChannels: 1,
        sampleRate: 48_000,
        quality: new Quality({ bitrate: 64_000 }),
      })
      if (!supported) registerAacEncoder()
    })()
  }
  return aacReady
}

function abortError(): Error {
  return new DOMException('영상 변환을 취소했습니다.', 'AbortError')
}
