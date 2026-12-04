import { getMuteState } from './audio';

// Short vibration on phones that support it (Android browsers; iOS Safari does not).
// The sound switch covers it too: a muted game stays still.
export function buzz(pattern: number | number[]): void {
  if (getMuteState()) return;
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // Not allowed or not supported: nothing to do
  }
}
