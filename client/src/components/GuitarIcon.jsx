import React from 'react';

/**
 * Animated guitar icon with vibrating strings
 * Uses CSS transform animations (widely supported) instead of d: path()
 * Props: size (default 24), className
 */
function GuitarIcon({ size = 24, className = '' }) {
  const s = size;

  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <style>{`
        @keyframes strum1 {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-0.8px); }
          75% { transform: translateX(0.8px); }
        }
        @keyframes strum2 {
          0%, 100% { transform: translateX(0); }
          33% { transform: translateX(-0.7px); }
          66% { transform: translateX(0.7px); }
        }
        @keyframes strum3 {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(0.7px); }
          75% { transform: translateX(-0.7px); }
        }
        @keyframes strum4 {
          0%, 100% { transform: translateX(0); }
          33% { transform: translateX(0.6px); }
          66% { transform: translateX(-0.6px); }
        }
        .gs1 { animation: strum1 0.15s ease-in-out infinite; }
        .gs2 { animation: strum2 0.12s ease-in-out infinite; }
        .gs3 { animation: strum3 0.10s ease-in-out infinite; }
        .gs4 { animation: strum4 0.13s ease-in-out infinite; }
      `}</style>

      {/* Guitar body - acoustic shape */}
      <ellipse cx="11" cy="15" rx="7" ry="6" strokeWidth="1.5" />
      {/* Sound hole */}
      <circle cx="11" cy="15.5" r="2" strokeWidth="1" opacity="0.6" />
      {/* Neck */}
      <rect x="9.5" y="2" width="3" height="8" rx="1" strokeWidth="1.5" fill="none" />
      {/* Headstock */}
      <rect x="9" y="1" width="4" height="2" rx="0.8" strokeWidth="1" fill="none" />
      {/* Bridge */}
      <line x1="8" y1="17.5" x2="14" y2="17.5" strokeWidth="1" opacity="0.5" />

      {/* Animated strings - using line elements with transform animation */}
      <line className="gs1" x1="8" y1="7" x2="8" y2="17" strokeWidth="0.5" opacity="0.7" />
      <line className="gs2" x1="10" y1="6.5" x2="10" y2="17.5" strokeWidth="0.5" opacity="0.7" />
      <line className="gs3" x1="12" y1="6.5" x2="12" y2="17.5" strokeWidth="0.5" opacity="0.7" />
      <line className="gs4" x1="14" y1="7" x2="14" y2="17" strokeWidth="0.5" opacity="0.7" />

      {/* Tuning pegs */}
      <circle cx="9.5" cy="1.5" r="0.4" fill="currentColor" />
      <circle cx="12.5" cy="1.5" r="0.4" fill="currentColor" />
    </svg>
  );
}

export default GuitarIcon;
