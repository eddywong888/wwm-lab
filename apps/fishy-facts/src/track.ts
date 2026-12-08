/**
 * Fire-and-forget play counter. Counts once per browser session, and only when served from the
 * real site (not a local dev server).
 */
export function trackPlay(): void {
  try {
    if (location.protocol !== 'https:' && location.protocol !== 'http:') return
    if (['localhost', '127.0.0.1'].includes(location.hostname)) return
    const flag = 'wwmlab-fishyfacts-counted'
    if (sessionStorage.getItem(flag)) return
    sessionStorage.setItem(flag, '1')
    fetch('/api/hits?k=fishy-facts-play', { method: 'POST' }).catch(() => {})
  } catch {
    // Tracking must never break the game.
  }
}
