import { useId } from 'react';

/** Geometric HCMUT-inspired hexagonal engineering shield fused with an athletic barbell emblem. */
export function BkCrestIcon({ className = 'h-10 w-10' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const shieldId = `bk-shield-${uid}`;
  const barId = `bk-bar-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden={true}
    >
      <defs>
        <linearGradient
          id={shieldId}
          x1="8"
          y1="4"
          x2="56"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#030391" />
          <stop offset="55%" stopColor="#1488DB" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient
          id={barId}
          x1="12"
          y1="24"
          x2="52"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
      </defs>
      <path
        d="M32 3L57 17.5V46.5L32 61L7 46.5V17.5L32 3Z"
        fill={`url(#${shieldId})`}
        stroke="#38BDF8"
        strokeOpacity="0.7"
        strokeWidth="1.5"
      />
      <path
        d="M32 10L50 20.5V43.5L32 54L14 43.5V20.5L32 10Z"
        fill="#06122B"
        fillOpacity="0.42"
        stroke="#E0F2FE"
        strokeOpacity="0.34"
        strokeWidth="1.2"
      />
      <path
        d="M32 10V23M32 41V54M14 20.5L24 26M50 20.5L40 26M14 43.5L24 38M50 43.5L40 38"
        stroke="#7DD3FC"
        strokeOpacity="0.3"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M26 17.5L32 14L38 17.5"
        stroke="#F8FAFC"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 25.5L20 23.2L24 25.5V38.5L20 40.8L16 38.5V25.5Z"
        fill="#F8FAFC"
      />
      <path
        d="M40 25.5L44 23.2L48 25.5V38.5L44 40.8L40 38.5V25.5Z"
        fill="#F8FAFC"
      />
      <rect x="11.5" y="27.5" width="4" height="9" rx="1.2" fill={`url(#${barId})`} />
      <rect x="48.5" y="27.5" width="4" height="9" rx="1.2" fill={`url(#${barId})`} />
      <rect x="22" y="29.5" width="20" height="5" rx="2.2" fill={`url(#${barId})`} />
      <circle cx="32" cy="32" r="2.2" fill="#06122B" />
      <path
        d="M26 46.5L32 50L38 46.5"
        stroke="#FB923C"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
