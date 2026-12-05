// A tiny inline icon set. Inline SVG keeps the bundle small, works offline and
// lets each icon inherit the current text colour.

export type IconName =
  | 'home'
  | 'search'
  | 'scheme'
  | 'chat'
  | 'doc'
  | 'shield'
  | 'vault'
  | 'tracker'
  | 'mic'
  | 'admin'
  | 'store'
  | 'stamp'
  | 'globe'
  | 'image'
  | 'bug'
  | 'eye'
  | 'fingerprint'
  | 'report'
  | 'menu'
  | 'close'
  | 'logout'
  | 'user'
  | 'chevron'
  | 'check'
  | 'warning'
  | 'download'
  | 'lock'
  | 'trash'
  | 'info'
  | 'arrow'
  | 'clock'

// 24x24 grid, stroke-based, drawn simply on purpose.
const PATHS: Record<IconName, string> = {
  home: 'M3 10.5 12 3l9 7.5M5 9.5V21h5v-6h4v6h5V9.5',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
  scheme: 'M4 7h16M4 12h10M4 17h7M17 14l3 3-3 3',
  chat: 'M4 5h16v11H9l-5 4V5Z',
  doc: 'M7 3h7l5 5v13H7V3Zm7 0v5h5M9.5 13h6M9.5 17h4',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Zm-3 9 2 2 4-4',
  vault: 'M4 4h16v16H4V4Zm6 8a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm2-6v2m0 8v2',
  tracker: 'M4 6h10v14H4V6Zm10 4h6v10h-6M7 10h4M7 14h4',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 9a6 6 0 0 0 12 0M12 18v3',
  admin: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7l8-4Zm0 6v4m0 3h.01',
  store: 'M4 9h16l-1.5-5H5.5L4 9Zm1 0v11h14V9M9 20v-6h6v6',
  stamp: 'M9 4h6v4l2 3v3H7v-3l2-3V4Zm-3 14h12v3H6v-3Z',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-18c3 3.5 3 14.5 0 18M3.5 9h17M3.5 15h17',
  image: 'M4 5h16v14H4V5Zm0 10 4-4 4 4 3-3 5 5M15.5 9.5h.01',
  bug: 'M9 8a3 3 0 0 1 6 0v1H9V8Zm-2 4h10v4a5 5 0 0 1-10 0v-4Zm-3-2h3m11 0h3M4 17h3m10 0h3M7 12v3m10-3v3',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  fingerprint: 'M12 3a9 9 0 0 1 9 9M12 7a5 5 0 0 1 5 5M8 12a4 4 0 0 1 8 0v3M12 12v6m-4-3v3M5 8a9 9 0 0 0-2 6',
  report: 'M7 3h7l5 5v13H7V3Zm7 0v5h5M10 13l4 4m0-4-4 4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h9',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0',
  chevron: 'M9 6l6 6-6 6',
  check: 'M5 13l4 4L19 7',
  warning: 'M12 4l9 16H3l9-16Zm0 6v4m0 3h.01',
  download: 'M12 4v10m0 0 4-4m-4 4-4-4M5 20h14',
  lock: 'M6 11h12v9H6v-9Zm3 0V8a3 3 0 0 1 6 0v3',
  trash: 'M5 7h14M9 7V4h6v3m-8 0 1 13h8l1-13',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5m0-8h.01',
  arrow: 'M4 12h15m0 0-6-6m6 6-6 6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2',
}

export function Icon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
