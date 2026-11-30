import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 24, rest: SVGProps<SVGSVGElement>) => ({
  width: size,
  height: size,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...rest,
});

/** Today: a barbell seen from the side */
export const IconToday = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M2.5 12h19" />
    <rect x="5" y="6.5" width="3" height="11" rx="1" />
    <rect x="16" y="6.5" width="3" height="11" rx="1" />
    <path d="M3.5 9.5v5M20.5 9.5v5" />
  </svg>
);

export const IconHistory = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M4 5v4h4" />
    <path d="M4.6 9A8 8 0 1 1 4 12" />
    <path d="M12 8v4.5l3 2" />
  </svg>
);

/** Body: bathroom scale */
export const IconBody = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
    <path d="M8 9.5a5 5 0 0 1 8 0" />
    <path d="M12 9.6l1.4-2" />
  </svg>
);

export const IconSettings = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2" />
    <circle cx="10" cy="17" r="2" />
  </svg>
);

export const IconPlus = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.4, ...r })}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const IconMinus = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.4, ...r })}>
    <path d="M5 12h14" />
  </svg>
);

export const IconCheck = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.6, ...r })}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export const IconChevronDown = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.2, ...r })}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const IconChevronRight = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.2, ...r })}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);

export const IconArrowUp = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.4, ...r })}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

export const IconUndo = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);

export const IconTimer = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2.5M9.5 2.5h5" />
  </svg>
);

export const IconPlay = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />
  </svg>
);

export const IconPause = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.6, ...r })}>
    <path d="M9 6v12M15 6v12" />
  </svg>
);

export const IconFlame = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M12 21c4 0 6.5-2.6 6.5-6.3 0-3.9-3-6.2-4.3-9.7-.4 2.3-1.6 3.6-3 4.6C10 7.7 9.6 5.5 10 3c-3 2.3-4.5 6.4-4.5 10.5C5.5 18.1 8 21 12 21z" />
  </svg>
);

export const IconTrophy = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0V4z" />
    <path d="M7.5 6H4.5v1.5A3 3 0 0 0 7.6 10.5M16.5 6h3v1.5a3 3 0 0 1-3.1 3" />
    <path d="M12 13.5V17M8.5 20h7M9.5 17h5v3h-5z" />
  </svg>
);

export const IconWifiOff = ({ size, ...r }: P) => (
  <svg {...base(size, r)}>
    <path d="M3 3l18 18" />
    <path d="M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.7M14.5 10.4A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.5-2.8M11 5.1a15 15 0 0 1 11 4.4" />
    <circle cx="12" cy="20" r=".6" fill="currentColor" />
  </svg>
);

export const IconClose = ({ size, ...r }: P) => (
  <svg {...base(size, { strokeWidth: 2.2, ...r })}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
