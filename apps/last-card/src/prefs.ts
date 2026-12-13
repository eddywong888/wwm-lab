import { safeStorageGet, safeStorageSet } from './net/protocol.ts'
import { freeAvatar, isAvatar } from './game/avatars.ts'

const HIDE_LIFT_KEY = 'wwmlab-lastcard-hide-lift'

/** This player's own choice to play without the lift, even in a room that allows it. Kept on this device. */
export function getHideLift(): boolean {
  return safeStorageGet(HIDE_LIFT_KEY) === '1'
}

export function setHideLift(hide: boolean): void {
  safeStorageSet(HIDE_LIFT_KEY, hide ? '1' : '0')
}

const SORT_KEY = 'wwmlab-lastcard-sort'

/** How this player's hand is laid out: as dealt, grouped by suit, or in number order. Kept on this device. */
export type HandSort = 'off' | 'suit' | 'number'
export const HAND_SORTS: readonly HandSort[] = ['off', 'suit', 'number']

export function getHandSort(): HandSort {
  const v = safeStorageGet(SORT_KEY)
  return v === 'suit' || v === 'number' ? v : 'off'
}

export function setHandSort(sort: HandSort): void {
  safeStorageSet(SORT_KEY, sort)
}

const AVATAR_KEY = 'wwmlab-lastcard-avatar'
let face: string | null = null

/** The face this player shows. Kept on this device; the first visit gets one at random. */
export function getAvatar(): string {
  const v = safeStorageGet(AVATAR_KEY)
  if (isAvatar(v)) return (face = v)
  // Nothing stored (first visit, or storage is blocked): pick once and keep it for this visit.
  face ??= freeAvatar([])
  safeStorageSet(AVATAR_KEY, face)
  return face
}

export function setAvatar(id: string): void {
  if (!isAvatar(id)) return
  face = id
  safeStorageSet(AVATAR_KEY, id)
}
