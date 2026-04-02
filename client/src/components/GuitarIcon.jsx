import React from 'react';

/**
 * Animated guitar icon with vibrating strings
 * Props: size (default 24), className
 */
function GuitarIcon({ size = 24, className = '' }) {
  const s = size;
  const scale = s / 24;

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
        @keyframes vibrate1 {
          0%, 100% { d: path("M 8 7 Q 8 12, 8 17"); }
          25% { d: path("M 8 7 Q 7.2 12, 8 17"); }
          75% { d: path("M 8 7 Q 8.8 12, 8 17"); }
        }
        @keyframes vibrate2 {
          0%, 100% { d: path("M 10 6.5 Q 10 12, 10 17.5"); }
          33% { d: path("M 10 6.5 Q 9.3 12, 10 17.5"); }
          66% { d: path("M 10 6.5 Q 10.7 12, 10 17.5"); }
        }
        @keyframes vibrate3 {
          0%, 100% { d: path("M 12 6.5 Q 12 12, 12 17.5"); }
          25% { d: path("M 12 6.5 Q 12.7 12, 12 17.5"); }
          75% { d: path("M 12 6.5 Q 11.3 12, 12 17.5"); }
        }
        @keyframes vibrate4 {
          0%, 100% { d: path("M 14 7 Q 14 12, 14 17"); }
          33% { d: path("M 14 7 Q 14.6 12, 14 17"); }
          66% { d: path("M 14 7 Q 13.4 12, 14 17"); }
        }
        .guitar-string-1 { animation: vibrate1 0.15s ease-in-out infinite; }
        .guitar-string-2 { animation: vibrate2 0.12s ease-in-out infinite; }
        .guitar-string-3 { animation: vibrate3 0.1s ease-in-out infinite; }
        .guitar-string-4 { animation: vibrate4 0.13s ease-in-out infinite; }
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

      {/* Animated strings */}
      <path className="guitar-string-1" d="M 8 7 Q 8 12, 8 17" strokeWidth="0.5" opacity="0.7" />
      <path className="guitar-string-2" d="M 10 6.5 Q 10 12, 10 17.5" strokeWidth="0.5" opacity="0.7" />
      <path className="guitar-string-3" d="M 12 6.5 Q 12 12, 12 17.5" strokeWidth="0.5" opacity="0.7" />
      <path className="guitar-string-4" d="M 14 7 Q 14 12, 14 17" strokeWidth="0.5" opacity="0.7" />

      {/* Tuning pegs */}
      <circle cx="9.5" cy="1.5" r="0.4" fill="currentColor" />
      <circle cx="12.5" cy="1.5" r="0.4" fill="currentColor" />
    </svg>
  );
}

export default GuitarIcon;
