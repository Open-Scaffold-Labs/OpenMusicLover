import React from 'react';

/**
 * OML Guitar Logo — Clean Acoustic (Option C)
 * Black outline, gold body fill, black strings.
 * Slow gentle rock animation + visible string vibration.
 * Props: size (default 24), className
 */
function GuitarIcon({ size = 24, className = '' }) {
  const outline = '#111111';
  const gold = '#D4A017';
  const strings = '#111111';

  // Unique ID to avoid style collisions when multiple icons render
  const id = React.useId ? React.useId() : 'gi';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      style={{ overflow: 'visible' }}
    >
      <style>{`
        @keyframes ${id}-rock {
          0%, 100% { transform: rotate(-4deg); }
          50% { transform: rotate(4deg); }
        }
        @keyframes ${id}-vib1 {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-1.5px); }
          75% { transform: translateX(1.5px); }
        }
        @keyframes ${id}-vib2 {
          0%, 100% { transform: translateX(0); }
          33% { transform: translateX(1.2px); }
          66% { transform: translateX(-1.2px); }
        }
        @keyframes ${id}-vib3 {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-1px); }
          75% { transform: translateX(1px); }
        }
      `}</style>

      <g style={{
        animation: `${id}-rock 4s ease-in-out infinite`,
        transformBox: 'fill-box',
        transformOrigin: 'center',
      }}>
        {/* Body — gold filled, black outline */}
        <path
          d="M 32 60 C 20 60, 14 52, 14 45 C 14 39, 18 36, 21 34 C 18 32, 15 28, 15 23 C 15 16, 22 12, 32 12 C 42 12, 49 16, 49 23 C 49 28, 46 32, 43 34 C 46 36, 50 39, 50 45 C 50 52, 44 60, 32 60 Z"
          stroke={outline} strokeWidth="2.2" fill={gold}
        />
        {/* Sound hole — concentric rings */}
        <circle cx="32" cy="45" r="6.5" stroke={outline} strokeWidth="1.2" fill="none" />
        <circle cx="32" cy="45" r="4" stroke={outline} strokeWidth="0.6" opacity="0.5" fill="none" />
        {/* Rosette detail */}
        <circle cx="32" cy="45" r="8" stroke={outline} strokeWidth="0.4" opacity="0.25" strokeDasharray="2 2" fill="none" />
        {/* Bridge — curved */}
        <path d="M 27 53 Q 32 54.5, 37 53" stroke={outline} strokeWidth="1.2" strokeLinecap="round" fill="none" />
        {/* Neck — gold filled */}
        <rect x="29.5" y="3" width="5" height="11" rx="2" stroke={outline} strokeWidth="1.8" fill={gold} />
        {/* Headstock — gold filled */}
        <path
          d="M 28.5 4.5 L 28.5 1 Q 28.5 -0.5, 30 -0.5 L 34 -0.5 Q 35.5 -0.5, 35.5 1 L 35.5 4.5"
          stroke={outline} strokeWidth="1.8" fill={gold}
        />
        {/* Tuning machines */}
        <circle cx="27" cy="1" r="1.5" fill={outline} />
        <circle cx="27" cy="4.5" r="1.5" fill={outline} />
        <circle cx="37" cy="1" r="1.5" fill={outline} />
        <circle cx="37" cy="4.5" r="1.5" fill={outline} />
        {/* Fret lines */}
        <line x1="30.5" y1="6.5" x2="33.5" y2="6.5" stroke={outline} strokeWidth="0.5" opacity="0.5" />
        <line x1="30.5" y1="8.5" x2="33.5" y2="8.5" stroke={outline} strokeWidth="0.5" opacity="0.5" />
        <line x1="30.5" y1="10.5" x2="33.5" y2="10.5" stroke={outline} strokeWidth="0.5" opacity="0.5" />
        {/* Six strings — black, graduated thickness, visible vibration */}
        <line style={{ animation: `${id}-vib1 0.15s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="30.2" y1="4" x2="30.2" y2="53" stroke={strings} strokeWidth="0.7" opacity="0.7" />
        <line style={{ animation: `${id}-vib2 0.12s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="31" y1="4" x2="31" y2="53" stroke={strings} strokeWidth="0.6" opacity="0.7" />
        <line style={{ animation: `${id}-vib3 0.11s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="31.8" y1="4" x2="31.8" y2="53" stroke={strings} strokeWidth="0.5" opacity="0.7" />
        <line style={{ animation: `${id}-vib2 0.13s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="32.6" y1="4" x2="32.6" y2="53" stroke={strings} strokeWidth="0.45" opacity="0.7" />
        <line style={{ animation: `${id}-vib1 0.10s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="33.4" y1="4" x2="33.4" y2="53" stroke={strings} strokeWidth="0.4" opacity="0.7" />
        <line style={{ animation: `${id}-vib3 0.14s ease-in-out infinite`, transformBox: 'fill-box', transformOrigin: 'center' }}
          x1="34.2" y1="4" x2="34.2" y2="53" stroke={strings} strokeWidth="0.35" opacity="0.7" />
      </g>
    </svg>
  );
}

export default GuitarIcon;
