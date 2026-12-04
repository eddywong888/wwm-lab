// Short vibration on phones that support it (Android browsers; iOS Safari does not).
export function buzz(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // Not allowed or not supported: nothing to do
  }
}
