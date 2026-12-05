export interface CompressedVideo {
  blob: Blob
  poster: Blob
}

interface WorkerResponse {
  type: 'progress' | 'done' | 'error'
  id: string
  progress?: number
  blob?: Blob
  poster?: Blob
  name?: string
  message?: string
}

interface Job {
  id: string
  kind: 'compress' | 'poster'
  blob: Blob
  onProgress?: (progress: number) => void
  resolve: (result: CompressedVideo) => void
  reject: (error: Error) => void
  started: boolean
  cancelled: boolean
  done?: () => void
}

let worker: Worker | null = null
let activeJob: Job | null = null
let queue = Promise.resolve()
const jobs = new Map<string, Job>()

export function compressVideo(
  id: string,
  blob: Blob,
  onProgress?: (progress: number) => void,
): Promise<CompressedVideo> {
  return enqueue(id, 'compress', blob, onProgress)
}

export async function generateVideoPoster(id: string, blob: Blob): Promise<Blob> {
  const result = await enqueue(id, 'poster', blob)
  return result.poster
}

export function cancelVideoCompression(id: string): void {
  const job = jobs.get(id)
  if (!job) return
  job.cancelled = true
  if (!job.started) {
    jobs.delete(id)
    job.reject(abortError())
    return
  }
  worker?.postMessage({ type: 'cancel', id })
}

function enqueue(
  id: string,
  kind: Job['kind'],
  blob: Blob,
  onProgress?: (progress: number) => void,
): Promise<CompressedVideo> {
  return new Promise<CompressedVideo>((resolve, reject) => {
    const job: Job = { id, kind, blob, onProgress, resolve, reject, started: false, cancelled: false }
    jobs.set(id, job)
    queue = queue.then(() => run(job)).catch(() => {})
  })
}

function run(job: Job): Promise<void> {
  if (job.cancelled) return Promise.resolve()
  job.started = true
  activeJob = job
  const completion = new Promise<void>((resolve) => {
    job.done = resolve
  })
  try {
    ensureWorker().postMessage({ type: job.kind, id: job.id, blob: job.blob })
  } catch (error) {
    settleError(job, error)
  }
  return completion
}

function ensureWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./videoCompression.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data
    const job = jobs.get(message.id)
    if (!job) return
    if (message.type === 'progress') {
      job.onProgress?.(message.progress ?? 0)
    } else if (message.type === 'done') {
      if (!message.poster || (job.kind === 'compress' && !message.blob)) {
        settleError(job, new Error('변환 결과가 비어 있습니다.'))
      } else {
        settleSuccess(job, { blob: message.blob ?? job.blob, poster: message.poster })
      }
    } else if (message.type === 'error') {
      const error = new Error(message.message ?? '영상을 변환할 수 없습니다.')
      error.name = message.name ?? 'Error'
      settleError(job, error)
    }
  }
  worker.onerror = () => {
    if (activeJob) settleError(activeJob, new Error('영상 변환 Worker가 종료되었습니다.'))
    worker?.terminate()
    worker = null
  }
  return worker
}

function settleSuccess(job: Job, result: CompressedVideo): void {
  if (!jobs.has(job.id)) return
  jobs.delete(job.id)
  if (activeJob === job) activeJob = null
  job.resolve(result)
  job.done?.()
}

function settleError(job: Job, error: unknown): void {
  if (!jobs.has(job.id)) return
  jobs.delete(job.id)
  if (activeJob === job) activeJob = null
  job.reject(error instanceof Error ? error : new Error('영상을 변환할 수 없습니다.'))
  job.done?.()
}

function abortError(): Error {
  return new DOMException('영상 변환을 취소했습니다.', 'AbortError')
}
