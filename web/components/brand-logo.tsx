import { useId } from "react";

export function BrandLogo({ className }: { className?: string }) {
  const clipId = useId();
  const gradientId = useId();

  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <defs>
        <clipPath id={clipId}>
          <rect width="32" height="32" rx="8" />
        </clipPath>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#34d399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <rect width="32" height="32" fill="#13161d" />
        <path d="M17 0H32V32H6L17 0Z" fill={`url(#${gradientId})`} />
        <rect x="7" y="6.8" width="15" height="5" rx="2" fill="#0b0e14" />
        <rect x="5.3" y="10.5" width="21.2" height="14.5" rx="3.5" fill="#f8fafc" />
        <rect x="19" y="15.2" width="8" height="5" rx="2.5" fill="#0b0e14" />
        <circle cx="21.6" cy="17.7" r="1.3" fill="#34d399" />
      </g>
    </svg>
  );
}
