import { safeStorageGet, safeStorageSet } from './net/protocol.ts'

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
