import { safeStorageGet, safeStorageSet } from './net/protocol.ts'

const HIDE_LIFT_KEY = 'wwmlab-lastcard-hide-lift'

/** This player's own choice to play without the lift, even in a room that allows it. Kept on this device. */
export function getHideLift(): boolean {
  return safeStorageGet(HIDE_LIFT_KEY) === '1'
}

export function setHideLift(hide: boolean): void {
  safeStorageSet(HIDE_LIFT_KEY, hide ? '1' : '0')
}
