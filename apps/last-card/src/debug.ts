import type { HostRoom } from './net/host.ts'
import type { GuestRoom } from './net/guest.ts'

export interface DebugHandle {
  host: HostRoom | null
  guest: GuestRoom | null
}

declare global {
  interface Window {
    __lastcard?: DebugHandle
  }
}

/** Exposes the live room instances for automated testing. */
export function setDebug(host: HostRoom | null, guest: GuestRoom | null): void {
  window.__lastcard = { host, guest }
}
