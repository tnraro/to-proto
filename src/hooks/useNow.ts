import { useEffect, useState } from 'react'

const REFRESH_MS = 60_000

/**
 * Wall clock for render, without calling impure Date.now() in the render body.
 * The snapshot refreshes on focus/visibility and once a minute, so today
 * markers and relative stat cutoffs cannot go stale in a long-lived tab.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const update = () => setNow(Date.now())
    const onVisibility = () => {
      if (document.visibilityState === 'visible') update()
    }
    const timer = setInterval(update, REFRESH_MS)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return now
}
