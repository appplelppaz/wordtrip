type Props = { className?: string };

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** One country: a map pin dropped on a single place. */
export function PinIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M12 21.5c4.4-4.2 6.6-7.7 6.6-10.6a6.6 6.6 0 1 0-13.2 0c0 2.9 2.2 6.4 6.6 10.6Z" />
      <circle cx="12" cy="10.6" r="2.4" />
    </svg>
  );
}

/** The whole world: a globe with a meridian sweeping across it. */
export function GlobeIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3.2 9.5h17.6M3.2 14.5h17.6" />
      <path d="M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3Z" />
    </svg>
  );
}

/** Latest uploads: a clock, freshly wound. */
export function ClockIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6.8V12l3.6 2.2" />
    </svg>
  );
}

export function BackIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M19 12H5.5M11 5.5 4.5 12l6.5 6.5" />
    </svg>
  );
}

export function NextIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M5.5 5.2 15 12l-9.5 6.8V5.2Z" />
      <path d="M18.5 5.5v13" />
    </svg>
  );
}

export function RetryIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4.5V10h-5.5" />
    </svg>
  );
}

export function WarnIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.3v.2" />
    </svg>
  );
}

/** Sound is off: tapping restores it. */
export function MutedIcon({ className }: Props) {
  return (
    <svg {...base} className={className}>
      <path d="M11 5.5 6.5 9H3.5v6h3L11 18.5v-13Z" />
      <path d="m15.5 9.5 5 5M20.5 9.5l-5 5" />
    </svg>
  );
}
