import type { ReactNode } from 'react'

export type IconName =
  | 'dashboard'
  | 'discovery'
  | 'devices'
  | 'history'
  | 'diagnostics'
  | 'insights'
  | 'settings'
  | 'info'
  | 'sun'
  | 'moon'
  | 'close'
  | 'search'
  | 'refresh'
  | 'stop'
  | 'check'
  | 'warning'
  | 'network'
  | 'star'

interface IconProps {
  name: IconName
  size?: number
  className?: string
  title?: string
}

const paths: Record<IconName, ReactNode> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  discovery: (
    <>
      <circle cx="12" cy="12" r="2.25" />
      <path d="M5.65 18.35a9 9 0 0 1 0-12.7" />
      <path d="M18.35 5.65a9 9 0 0 1 0 12.7" />
      <path d="M8.45 15.55a5 5 0 0 1 0-7.1" />
      <path d="M15.55 8.45a5 5 0 0 1 0 7.1" />
    </>
  ),
  devices: (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
    </>
  ),
  history: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
      <path d="M4.5 5.5V9H8" />
    </>
  ),
  diagnostics: (
    <>
      <path d="M3 12h4l2-5 4 10 2-5h6" />
      <path d="M5 4.5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2Z" />
    </>
  ),
  insights: (
    <>
      <path d="M4 19V11" />
      <path d="M10 19V5" />
      <path d="M16 19v-8" />
      <path d="M22 19H2" />
    </>
  ),
  settings: (
    <>
      <path d="M4 7h10" />
      <path d="M18 7h2" />
      <circle cx="16" cy="7" r="2" />
      <path d="M4 17h2" />
      <path d="M10 17h10" />
      <circle cx="8" cy="17" r="2" />
      <path d="M4 12h5" />
      <path d="M13 12h7" />
      <circle cx="11" cy="12" r="2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 10v6" />
      <path d="M12 7.25h.01" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2.5v2" /><path d="M12 19.5v2" />
      <path d="M2.5 12h2" /><path d="M19.5 12h2" />
      <path d="m5.3 5.3 1.4 1.4" /><path d="m17.3 17.3 1.4 1.4" />
      <path d="m18.7 5.3-1.4 1.4" /><path d="m6.7 17.3-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 15.2A8.2 8.2 0 0 1 8.8 4a8.4 8.4 0 1 0 11.2 11.2Z" />,
  close: <><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  refresh: <><path d="M20 7v5h-5" /><path d="M4 17v-5h5" /><path d="M6.1 8.1A7.5 7.5 0 0 1 19.2 9" /><path d="M17.9 15.9A7.5 7.5 0 0 1 4.8 15" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  check: <path d="m5 12 4 4L19 6" />,
  warning: <><path d="M12 3 2.8 20h18.4L12 3Z" /><path d="M12 9v4" /><path d="M12 16.5h.01" /></>,
  network: <><circle cx="12" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="m10.8 8.2-3.6 7.1" /><path d="m13.2 8.2 3.6 7.1" /><path d="M8.5 18h7" /></>,
  star: <path d="m12 3 2.75 5.58 6.16.9-4.46 4.35 1.05 6.14L12 17.96 6.5 20.97l1.05-6.14-4.46-4.35 6.16-.9L12 3Z" />,
}

export function Icon({ name, size = 18, className = '', title }: IconProps) {
  return (
    <svg
      className={`app-icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {paths[name]}
    </svg>
  )
}
