import React from 'react';

/**
 * OML Guitar Logo — Clean Acoustic (Option C)
 * Minimal line-art acoustic with rosette, curved bridge,
 * six graduated strings, and a slow gentle rock animation.
 * Props: size (default 24), className
 */
function GuitarIcon({ size = 24, className = '' }) {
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
        @keyframes guitarRock {
          0%, 100% { transform: rotate(-3deg); }
          50% { transform: rotate(3deg); }
        }
        @keyframes sv1 { 0%,100%{ transform: translateX(0); } 25%{ transform: translateX(-0.4px); } 75%{ transform: translateX(0.4px); } }
        @keyframes sv2 { 0%,100%{ transform: translateX(0); } 33%{ transform: translateX(-0.35px); } 66%{ transform: translateX(0.35px); } }
        @keyframes sv3 { 0%,100%{ transform: translateX(0); } 25%{ transform: translateX(0.3px); } 75%{ transform: translateX(-0.3px); } }
        @keyframes sv4 { 0%,100%{ transform: translateX(0); } 33%{ transform: translateX(0.3px); } 66%{ transform: translateX(-0.3px); } }
        @keyframes sv5 { 0%,100%{ transform: translateX(0); } 40%{ transform: translateX(-0.25px); } 80%{ transform: translateX(0.25px); } }
        @keyframes sv6 { 0%,100%{ transform: translateX(0); } 30%{ transform: translateX(0.25px); } 70%{ transform: translateX(-0.25px); } }
        .oml-guitar-body { animation: guitarRock 4s ease-in-out infinite; transform-origin: 32px 32px; }
        .oml-s1 { animation: sv1 0.12s ease-in-out infinite; }
        .oml-s2 { animation: sv2 0.10s ease-in-out infinite; }
        .oml-s3 { animation: sv3 0.09s ease-in-out infinite; }
        .oml-s4 { animation: sv4 0.11s ease-in-out infinite; }
        .oml-s5 { animation: sv5 0.08s ease-in-out infinite; }
        .oml-s6 { animation: sv6 0.10s ease-in-out infinite; }
      `}</style>

      <g className="oml-guitar-body">
        {/* Body — classic acoustic silhouette with waist */}
        <path
          d="M 32 60 C 20 60, 14 52, 14 45 C 14 39, 18 36, 21 34 C 18 32, 15 28, 15 23 C 15 16, 22 12, 32 12 C 42 12, 49 16, 49 23 C 49 28, 46 32, 43 34 C 46 36, 50 39, 50 45 C 50 52, 44 60, 32 60 Z"
          stroke="currentColor" strokeWidth="2.2" fill="none"
        />
        {/* Sound hole — concentric rings */}
        <circle cx="32" cy="45" r="6.5" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="32" cy="45" r="4" stroke="currentColor" strokeWidth="0.6" opacity="0.4" />
        {/* Rosette detail */}
        <circle cx="32" cy="45" r="8" stroke="currentColor" strokeWidth="0.4" opacity="0.2" strokeDasharray="2 2" />
        {/* Bridge — curved */}
        <path d="M 27 53 Q 32 54.5, 37 53" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        {/* Neck */}
        <rect x="29.5" y="3" width="5" height="11" rx="2" stroke="currentColor" strokeWidth="1.8" fill="none" />
        {/* Headstock */}
        <path
          d="M 28.5 4.5 L 28.5 1 Q 28.5 -0.5, 30 -0.5 L 34 -0.5 Q 35.5 -0.5, 35.5 1 L 35.5 4.5"
          stroke="currentColor" strokeWidth="1.8" fill="none"
        />
        {/* Tuning machines */}
        <circle cx="27" cy="1" r="1.5" fill="currentColor" />
        <circle cx="27" cy="4.5" r="1.5" fill="currentColor" />
        <circle cx="37" cy="1" r="1.5" fill="currentColor" />
        <circle cx="37" cy="4.5" r="1.5" fill="currentColor" />
        {/* Fret lines */}
        <line x1="30.5" y1="6.5" x2="33.5" y2="6.5" stroke="currentColor" strokeWidth="0.5" opacity="0.35" />
        <line x1="30.5" y1="8.5" x2="33.5" y2="8.5" stroke="currentColor" strokeWidth="0.5" opacity="0.35" />
        <line x1="30.5" y1="10.5" x2="33.5" y2="10.5" stroke="currentColor" strokeWidth="0.5" opacity="0.35" />
        {/* Six strings — graduated thickness, low E to high E */}
        <line className="oml-s1" x1="30.2" y1="4" x2="30.2" y2="53" stroke="currentColor" strokeWidth="0.7" opacity="0.6" />
        <line className="oml-s2" x1="31" y1="4" x2="31" y2="53" stroke="currentColor" strokeWidth="0.6" opacity="0.6" />
        <line className="oml-s3" x1="31.8" y1="4" x2="31.8" y2="53" stroke="currentColor" strokeWidth="0.5" opacity="0.6" />
        <line className="oml-s4" x1="32.6" y1="4" x2="32.6" y2="53" stroke="currentColor" strokeWidth="0.45" opacity="0.6" />
        <line className="oml-s5" x1="33.4" y1="4" x2="33.4" y2="53" stroke="currentColor" strokeWidth="0.4" opacity="0.6" />
        <line className="oml-s6" x1="34.2" y1="4" x2="34.2" y2="53" stroke="currentColor" strokeWidth="0.35" opacity="0.6" />
      </g>
    </svg>
  );
}

export default GuitarIcon;
