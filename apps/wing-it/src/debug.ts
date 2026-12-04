import type { HostRoom } from './net/host.ts'
import type { GuestRoom } from './net/guest.ts'
import type { Flight } from './play/flight.ts'
import type { Stage } from './render/stage.ts'

export interface DebugHandle {
  host: HostRoom | null
  guest: GuestRoom | null
  flight: Flight | null
  stage: Stage | null
}

declare global {
  interface Window {
    __wingit?: DebugHandle
  }
}

/** Exposes the live objects for automated testing. */
export function setDebug(part: Partial<DebugHandle>): void {
  window.__wingit = { host: null, guest: null, flight: null, stage: null, ...window.__wingit, ...part }
}
