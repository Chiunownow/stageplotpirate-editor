import type { ReactNode } from 'react';

export type IconName =
  | 'select' | 'hand' | 'text' | 'rect' | 'ellipse' | 'line' | 'arrow'
  | 'undo' | 'redo' | 'trash' | 'copy' | 'cut' | 'duplicate' | 'clipboard'
  | 'lock' | 'unlock' | 'eye' | 'eyeOff' | 'layers' | 'image' | 'grid' | 'magnet'
  | 'search' | 'plus' | 'minus' | 'close' | 'check' | 'chevronDown' | 'chevronUp'
  | 'chevronLeft' | 'chevronRight' | 'more' | 'grip' | 'menu'
  | 'download' | 'upload' | 'file' | 'save' | 'spark' | 'help' | 'info'
  | 'alignLeft' | 'alignCenterH' | 'alignRight' | 'alignTop' | 'alignCenterV' | 'alignBottom'
  | 'distributeH' | 'distributeV' | 'bringFront' | 'sendBack' | 'bringForward' | 'sendBackward'
  | 'group' | 'ungroup' | 'rotate' | 'zoomIn' | 'zoomOut' | 'fit'
  | 'panelLeft' | 'panelRight' | 'settings' | 'swatch' | 'flipH' | 'flipV'
  | 'bold' | 'italic' | 'alignTextLeft' | 'alignTextCenter' | 'alignTextRight'
  | 'stage' | 'keyboard' | 'link' | 'external' | 'github' | 'warn' | 'circle' | 'diamond'
  | 'moveUp' | 'moveDown' | 'selectAll' | 'preset' | 'sparkles' | 'code';

const P: Record<IconName, ReactNode> = {
  select: <path d="M5 3l7.5 17 2.4-6.6L21.5 11 5 3z" fill="currentColor" stroke="none" />,
  hand: (
    <>
      <path d="M8 12V6.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M11 10.5V4.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M14 10.5V6.5a1.5 1.5 0 0 1 3 0V13a6.5 6.5 0 0 1-6.5 6.5H10a5.5 5.5 0 0 1-4.4-2.2L3.4 14.3a1.6 1.6 0 0 1 2.6-1.9L8 14.5" />
    </>
  ),
  text: <path d="M5 5h14M12 5v14M9 19h6" />,
  rect: <rect x="4" y="4" width="16" height="16" rx="1.5" />,
  ellipse: <circle cx="12" cy="12" r="8.2" />,
  line: (
    <>
      <path d="M5.5 18.5L18.5 5.5" />
      <circle cx="4" cy="20" r="2" fill="#fff" />
      <circle cx="20" cy="4" r="2" fill="#fff" />
    </>
  ),
  arrow: <path d="M4 20L20 4M13 4h7v7" />,
  undo: <path d="M9 7L4 12l5 5M4 12h9.5a5.5 5.5 0 0 1 0 11H10" />,
  redo: <path d="M15 7l5 5-5 5M20 12h-9.5a5.5 5.5 0 0 0 0 11H14" />,
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9L17.5 7M10 11v5M14 11v5" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="1.5" />
      <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </>
  ),
  cut: (
    <>
      <circle cx="6.5" cy="6.5" r="2.5" />
      <circle cx="6.5" cy="17.5" r="2.5" />
      <path d="M8.5 8.5L20 20M8.5 15.5L20 4" />
    </>
  ),
  duplicate: (
    <>
      <rect x="4" y="4" width="11" height="11" rx="1.5" />
      <path d="M9 20h9.5A1.5 1.5 0 0 0 20 18.5V9M13 9h7v7" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 4.5V3h6v1.5M8 10h8M8 14h8M8 18h5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2.5" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 7.5-2M12 14v2.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: <path d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6.1c6 0 9.5 5.9 9.5 5.9a17 17 0 0 1-2.9 3.6M6.5 7.4A16 16 0 0 0 2.5 12s3.5 6 9.5 6a9.5 9.5 0 0 0 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" />,
  layers: <path d="M12 3l9 5-9 5-9-5 9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5" />,
  image: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 17l4.5-4.5 3.5 3.5 2.5-2.5 5.5 5.5" />
    </>
  ),
  grid: (
    <>
      {[5, 12, 19].map((x) => [5, 12, 19].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" fill="currentColor" stroke="none" />))}
    </>
  ),
  magnet: <path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4H6zM4 8h4M16 8h4" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M4.5 12.5l5 5 10-11" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  chevronUp: <path d="M6 15l6-6 6 6" />,
  chevronLeft: <path d="M15 6l-6 6 6 6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  grip: (
    <>
      {[8, 16].map((x) => [7, 12, 17].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" stroke="none" />))}
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M5 20h14" />,
  upload: <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />,
  file: (
    <>
      <path d="M6 3h8l4 4v14H6V3z" />
      <path d="M14 3v4h4" />
    </>
  ),
  save: (
    <>
      <path d="M4 4h13l3 3v13H4V4z" />
      <path d="M8 4v6h8V4M8 20v-6h8v6" />
    </>
  ),
  spark: (
    <>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" fill="currentColor" stroke="none" />
      <path d="M18.5 15.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" fill="currentColor" stroke="none" />
    </>
  ),
  sparkles: (
    <>
      <path d="M11 3l1.4 4.1L16.5 8.5l-4.1 1.4L11 14l-1.4-4.1L5.5 8.5l4.1-1.4L11 3z" />
      <path d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8L18 14z" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.2a2.6 2.6 0 0 1 5.1.8c0 1.8-2.6 2-2.6 3.8M12 17.5h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  alignLeft: <path d="M4 4v16M8 7.5h11M8 12h7M8 16.5h10" />,
  alignCenterH: <path d="M12 3v18M6.5 7.5h11M8.5 12h7M6 16.5h12" />,
  alignRight: <path d="M20 4v16M5 7.5h11M9 12h7M6 16.5h10" />,
  alignTop: <path d="M4 4h16M7.5 8v11M12 8v7M16.5 8v10" />,
  alignCenterV: <path d="M3 12h18M7.5 6.5v11M12 8.5v7M16.5 6v12" />,
  alignBottom: <path d="M4 20h16M7.5 5v11M12 9v7M16.5 6v10" />,
  distributeH: <path d="M4 4v16M20 4v16M9.5 7.5h5M9.5 12h5M9.5 16.5h5" />,
  distributeV: <path d="M4 4h16M4 20h16M7.5 9.5v5M12 9.5v5M16.5 9.5v5" />,
  bringFront: (
    <>
      <rect x="4" y="8" width="10" height="10" rx="1" />
      <path d="M16 4h4v4M15 9l5-5" />
    </>
  ),
  sendBack: (
    <>
      <rect x="10" y="6" width="10" height="10" rx="1" />
      <path d="M8 20H4v-4M9 15l-5 5" />
    </>
  ),
  bringForward: (
    <>
      <rect x="4" y="8" width="10" height="10" rx="1" />
      <path d="M17 16V6h-6M14 9l3-3 3 3" />
    </>
  ),
  sendBackward: (
    <>
      <rect x="10" y="6" width="10" height="10" rx="1" />
      <path d="M7 8V18h6M10 15l-3 3-3-3" />
    </>
  ),
  group: (
    <>
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <rect x="13" y="13" width="8" height="8" rx="1" />
      <path d="M3 13v8h8M13 3h8v8" strokeDasharray="2 2" />
    </>
  ),
  ungroup: (
    <>
      <rect x="3" y="4" width="7" height="7" rx="1" />
      <rect x="14" y="13" width="7" height="7" rx="1" />
      <path d="M14 4h6v6M4 14v6h6" strokeDasharray="2 2" />
    </>
  ),
  rotate: <path d="M20 11a8 8 0 1 0-2.6 6M20 4v7h-7" />,
  zoomIn: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21M7.5 10.5h6" />
    </>
  ),
  fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  panelLeft: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </>
  ),
  panelRight: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M15 4v16" />
    </>
  ),
  settings: <path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12M20 17h0M14 5v4M8 10v4M16 15v4" />,
  swatch: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v8.5l6 6" />
    </>
  ),
  flipH: <path d="M12 3v18M4 7l5 5-5 5V7zM20 7l-5 5 5 5V7z" />,
  flipV: <path d="M3 12h18M7 4l5 5 5-5H7zM7 20l5-5 5 5H7z" />,
  bold: <text x="7" y="18" fontFamily="system-ui, sans-serif" fontSize="16" fontWeight="800" fill="currentColor" stroke="none">B</text>,
  italic: <text x="9" y="18" fontFamily="Georgia, serif" fontSize="16" fontStyle="italic" fill="currentColor" stroke="none">I</text>,
  alignTextLeft: <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />,
  alignTextCenter: <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />,
  alignTextRight: <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />,
  stage: (
    <>
      <path d="M3 19h18M5 19v-9h14v9M9 10V5h6v5" />
      <path d="M8 15h8" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6" />
    </>
  ),
  link: <path d="M10 14a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 7.3M14 10a4 4 0 0 0-5.7 0L6 12.3a4 4 0 0 0 5.7 5.7l1.3-1.3" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />,
  github: (
    <path
      fill="currentColor"
      stroke="none"
      d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.1c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z"
    />
  ),
  warn: <path d="M12 3l9.5 17h-19L12 3zM12 9v5M12 17.5h.01" />,
  circle: <circle cx="12" cy="12" r="7" />,
  diamond: <path d="M12 3l9 9-9 9-9-9 9-9z" />,
  moveUp: <path d="M12 20V5M6 11l6-6 6 6" />,
  moveDown: <path d="M12 4v15M6 13l6 6 6-6" />,
  selectAll: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" strokeDasharray="3 2" />
      <path d="M9 9h6v6H9z" fill="currentColor" stroke="none" />
    </>
  ),
  preset: (
    <>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <rect x="3" y="13" width="8" height="7" rx="1.5" />
      <rect x="14" y="13" width="7" height="7" rx="1.5" />
    </>
  ),
  code: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />,
};

export function Icon({
  name,
  size = 18,
  className,
  strokeWidth = 1.8,
}: {
  name: IconName;
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {P[name]}
    </svg>
  );
}

export function Logo({ size = 28, variant = 'mark' }: { size?: number; variant?: 'mark' | 'full' }) {
  const src = variant === 'full' ? './brand/logo-512.png' : './brand/mark-192.png';
  return (
    <span className={`logo${variant === 'full' ? ' logo-full' : ''}`} style={{ width: size, height: size }}>
      <img src={src} width={size} height={size} alt="StagePlotPirate" draggable={false} />
    </span>
  );
}
