import type { ReactNode } from 'react'

function Icon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

type P = { size?: number }

export const IconCopy = (p: P) => (
  <Icon {...p}>
    <rect x="8.500" y="8.500" width="11" height="11" rx="2.500" />
    <path d="M15.500 5.500v-.5a2 2 0 0 0-2-2H6.500a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2H7" />
  </Icon>
)
export const IconCheck = (p: P) => (
  <Icon {...p}>
    <path d="M5 12.500l4.500 4.500L19 7.500" />
  </Icon>
)
export const IconShare = (p: P) => (
  <Icon {...p}>
    <path d="M12 15V3.500M7.500 7.500L12 3l4.500 4.500M5 12.500v5.500a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.500" />
  </Icon>
)
export const IconBot = (p: P) => (
  <Icon {...p}>
    <rect x="4.500" y="8" width="15" height="11" rx="3.500" />
    <path d="M12 8V4.500M9.300 13v1.500M14.700 13v1.500M2.500 12.500v2.500M21.500 12.500v2.500" />
    <circle cx="12" cy="3.500" r="1" />
  </Icon>
)
export const IconLeave = (p: P) => (
  <Icon {...p}>
    <path d="M14 4.500H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h7M10.500 12H20M16.500 8.500L20 12l-3.500 3.500" />
  </Icon>
)
export const IconHelp = (p: P) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.400 9.300a2.700 2.700 0 1 1 3.900 2.500c-.8.4-1.300 1-1.300 1.900" />
    <circle cx="12" cy="16.900" r=".6" fill="currentColor" />
  </Icon>
)
export const IconSound = ({ off, ...p }: P & { off?: boolean }) => (
  <Icon {...p}>
    <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />
    {off ? <path d="M16 9.500l5 5M21 9.500l-5 5" /> : <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" />}
  </Icon>
)
/** A hand of three cards; the middle one is lifted while the hint is on. */
export const IconLift = ({ off, ...p }: P & { off?: boolean }) => (
  <Icon {...p}>
    <rect x="2.500" y="9.500" width="5.500" height="9.500" rx="1.200" />
    <rect x="9.250" y={off ? 9.5 : 4.5} width="5.500" height="9.500" rx="1.200" />
    <rect x="16" y="9.500" width="5.500" height="9.500" rx="1.200" />
  </Icon>
)
export const IconPlus = (p: P) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
)
export const IconClose = (p: P) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
)
export const IconCrown = (p: P) => (
  <Icon {...p}>
    <path d="M4 8l4 4 4-6.500 4 6.500 4-4-1.500 10h-13z" fill="currentColor" fillOpacity=".25" />
  </Icon>
)
/** Long arrow showing which way play moves along the row of seats. */
export function IconFlow({ reverse }: { reverse: boolean }) {
  return (
    <svg
      width="54"
      height="14"
      viewBox="0 0 54 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={reverse ? { transform: 'scaleX(-1)' } : undefined}
    >
      <path d="M2 7h10M18 7h10M34 7h16M45 2.500L50 7l-5 4.500" />
    </svg>
  )
}
export const IconSmile = (p: P) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="8.500" />
    <path d="M8.500 13.500a4 4 0 0 0 7 0M9 9.500v.500M15 9.500v.500" />
  </Icon>
)
