/** The few line icons the docs need, drawn here rather than pulled from a library. */
const base = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export const SearchIcon = ({ className = "" }: { className?: string }) => (
  <svg aria-hidden="true" {...base} className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
export const MenuIcon = () => (
  <svg aria-hidden="true" {...base} width={20} height={20}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);
export const CloseIcon = () => (
  <svg aria-hidden="true" {...base} width={20} height={20}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const ArrowLeft = () => (
  <svg aria-hidden="true" {...base} width={14} height={14}>
    <path d="M19 12H5M11 18l-6-6 6-6" />
  </svg>
);
export const ArrowRight = () => (
  <svg aria-hidden="true" {...base} width={14} height={14}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
