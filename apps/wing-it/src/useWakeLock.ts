import { useEffect } from 'react'

interface WakeLockSentinelLike {
  release: () => Promise<void>
}

/** Keeps the screen awake while `active` (feature-detected; all errors ignored). */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active) return
    let sentinel: WakeLockSentinelLike | null = null
    let cancelled = false
    const request = () => {
      const wl = (navigator as unknown as {
        wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> }
      }).wakeLock
      if (!wl || cancelled || document.visibilityState !== 'visible') return
      wl.request('screen')
        .then((s) => {
          if (cancelled) void s.release().catch(() => {})
          else sentinel = s
        })
        .catch(() => {})
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', request)
      void sentinel?.release().catch(() => {})
    }
  }, [active])
}
