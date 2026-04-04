import React from 'react';

/**
 * Rizzona Waveform Logo
 * Soundwave arc with gradient from blue (#3b82f6) to pink (#ec4899)
 * Props: size (default 24), className
 */
function GuitarIcon({ size = 24, className = '' }) {
  const id = React.useId ? React.useId() : 'rz';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${id}-grad`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <path
        d="M8 52 Q8 12 32 12 Q56 12 56 52"
        fill="none"
        stroke={`url(#${id}-grad)`}
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="8" cy="52" r="4" fill="#3b82f6" />
      <circle cx="56" cy="52" r="4" fill="#ec4899" />
    </svg>
  );
}

export default GuitarIcon;
